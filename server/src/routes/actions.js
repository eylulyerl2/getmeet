import express from "express";
import { body, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { readId, findMeeting, canSeeMeeting, hasStarted, sendValidationErrors } from "../lib/meetings.js";

// Action items of one meeting: /api/meetings/:id/actions
// mergeParams: lets this router read :id from the address
const router = express.Router({ mergeParams: true });

router.use(requireAuth);

const STATUSES = ["todo", "in_progress", "done"];

const ACTION_SELECT =
  "SELECT a.id, a.meeting_id, a.description, a.assignee_id, a.status, u.name AS assignee_name, " +
  // DATE as "YYYY-MM-DD" text, so no time zone can move it by a day
  "to_char(a.due_date, 'YYYY-MM-DD') AS due_date " +
  "FROM action_items a LEFT JOIN users u ON u.id = a.assignee_id ";

// Database row -> object for the frontend
function toAction(row) {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    description: row.description,
    assignee: row.assignee_id ? { id: row.assignee_id, name: row.assignee_name } : null,
    dueDate: row.due_date,
    status: row.status,
  };
}

async function listActions(meetingId) {
  const result = await pool.query(
    ACTION_SELECT + "WHERE a.meeting_id = $1 ORDER BY a.created_at, a.id",
    [meetingId]
  );
  return result.rows.map(toAction);
}

async function findAction(meetingId, actionId) {
  if (!actionId) return null;
  const result = await pool.query(ACTION_SELECT + "WHERE a.meeting_id = $1 AND a.id = $2", [meetingId, actionId]);
  return result.rows[0] || null;
}

function handleValidation(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) return sendValidationErrors(result, res);
  next();
}

// Loads the meeting from :id; sends an error and returns null if the user may not see it
async function loadMeeting(req, res) {
  const meeting = await findMeeting(readId(req.params.id));
  if (!meeting) {
    res.status(404).json({ message: "Meeting not found." });
    return null;
  }
  if (!(await canSeeMeeting(meeting, req.user.id))) {
    res.status(403).json({ message: "You are not invited to this meeting." });
    return null;
  }
  return meeting;
}

// Rules for adding action items (proposal 3.2): organizer only,
// once the meeting has started, and not for a cancelled meeting
function checkCanAdd(meeting, user) {
  if (meeting.organizer_id !== user.id) return "Only the organizer can add action items.";
  if (meeting.status === "cancelled") return "This meeting is cancelled.";
  if (!hasStarted(meeting)) return "Action items can be added once the meeting has started.";
  return null;
}

// The assignee must be the organizer or an invited person
async function isInvited(meeting, userId) {
  if (userId === meeting.organizer_id) return true;
  const result = await pool.query(
    "SELECT 1 FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2",
    [meeting.id, userId]
  );
  return result.rowCount > 0;
}

const actionRules = [
  body("description").isString().trim().notEmpty().withMessage("Describe the task.")
    .isLength({ max: 500 }).withMessage("The task is too long (max 500 characters)."),
  body("assigneeId").optional({ values: "falsy" }).isInt({ min: 1 })
    .withMessage("Choose a valid person.").toInt(),
  body("dueDate").optional({ values: "falsy" })
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage("Use the date format YYYY-MM-DD.").bail()
    .isISO8601({ strict: true }).withMessage("This date does not exist."),
  body("status").optional({ values: "falsy" }).isIn(STATUSES)
    .withMessage("Status must be todo, in_progress or done."),
];

const statusRule = [
  body("status").isIn(STATUSES).withMessage("Status must be todo, in_progress or done."),
];

// GET /api/meetings/:id/actions - organizer and participants
router.get("/", async (req, res) => {
  const meeting = await loadMeeting(req, res);
  if (!meeting) return;
  res.json({ actions: await listActions(meeting.id) });
});

// POST /api/meetings/:id/actions - add a task (organizer, after the start)
router.post("/", actionRules, handleValidation, async (req, res) => {
  const meeting = await loadMeeting(req, res);
  if (!meeting) return;

  const problem = checkCanAdd(meeting, req.user);
  if (problem) return res.status(problem.startsWith("Only") ? 403 : 400).json({ message: problem });

  const { description, assigneeId, dueDate, status } = req.body;
  if (assigneeId && !(await isInvited(meeting, assigneeId))) {
    return res.status(400).json({ message: "The person must be invited to the meeting." });
  }

  const inserted = await pool.query(
    "INSERT INTO action_items (meeting_id, description, assignee_id, due_date, status) " +
      "VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [meeting.id, description, assigneeId || null, dueDate || null, status || "todo"]
  );
  const row = await findAction(meeting.id, inserted.rows[0].id);
  res.status(201).json({ action: toAction(row) });
});

// PUT /api/meetings/:id/actions/:actionId
// The organizer can change everything; the assignee can only change the status.
router.put("/:actionId", async (req, res) => {
  const meeting = await loadMeeting(req, res);
  if (!meeting) return;

  const existing = await findAction(meeting.id, readId(req.params.actionId));
  if (!existing) {
    return res.status(404).json({ message: "Action item not found." });
  }

  const isOrganizer = meeting.organizer_id === req.user.id;
  const isAssignee = existing.assignee_id === req.user.id;
  if (!isOrganizer && !isAssignee) {
    return res.status(403).json({ message: "Only the organizer or the assigned person can change this task." });
  }

  // The assignee can only change the status. The organizer can change everything,
  // or only the status (for example with the checkbox in the list).
  const onlyStatus = !isOrganizer || (Object.keys(req.body).length === 1 && "status" in req.body);
  const rules = onlyStatus ? statusRule : actionRules;
  for (const rule of rules) await rule.run(req);
  const result = validationResult(req);
  if (!result.isEmpty()) return sendValidationErrors(result, res);

  if (!onlyStatus) {
    const { description, assigneeId, dueDate, status } = req.body;
    if (assigneeId && !(await isInvited(meeting, assigneeId))) {
      return res.status(400).json({ message: "The person must be invited to the meeting." });
    }
    await pool.query(
      "UPDATE action_items SET description = $1, assignee_id = $2, due_date = $3, status = $4 WHERE id = $5",
      [description, assigneeId || null, dueDate || null, status || existing.status, existing.id]
    );
  } else {
    await pool.query("UPDATE action_items SET status = $1 WHERE id = $2", [req.body.status, existing.id]);
  }

  res.json({ action: toAction(await findAction(meeting.id, existing.id)) });
});

// DELETE /api/meetings/:id/actions/:actionId - organizer only
router.delete("/:actionId", async (req, res) => {
  const meeting = await loadMeeting(req, res);
  if (!meeting) return;
  if (meeting.organizer_id !== req.user.id) {
    return res.status(403).json({ message: "Only the organizer can delete action items." });
  }

  const result = await pool.query(
    "DELETE FROM action_items WHERE meeting_id = $1 AND id = $2",
    [meeting.id, readId(req.params.actionId)]
  );
  if (result.rowCount === 0) {
    return res.status(404).json({ message: "Action item not found." });
  }
  res.json({ actions: await listActions(meeting.id) });
});

export default router;