import express from "express";
import { body, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import {
  readId,
  findMeeting,
  canSeeMeeting,
  hasStarted,
  countAttendees,
  sendValidationErrors,
} from "../lib/meetings.js";

// mergeParams: lets this router read :id from /api/meetings/:id/participants
const router = express.Router({ mergeParams: true });

router.use(requireAuth);

// Full participant list of a meeting, the organizer first
async function listParticipants(meeting) {
  const result = await pool.query(
    "SELECT p.user_id, p.response, u.name, u.email, d.name AS department_name " +
      "FROM meeting_participants p " +
      "JOIN users u ON u.id = p.user_id " +
      "LEFT JOIN departments d ON d.id = u.department_id " +
      "WHERE p.meeting_id = $1 " +
      "ORDER BY (p.user_id = $2) DESC, u.name",
    [meeting.id, meeting.organizer_id]
  );
  return result.rows.map((row) => ({
    userId: row.user_id,
    name: row.name,
    email: row.email,
    departmentName: row.department_name,
    response: row.response,
    isOrganizer: row.user_id === meeting.organizer_id,
  }));
}

// Loads the meeting from :id and checks that the user is its organizer.
// Sends the error response itself and returns null if something is wrong.
async function loadOwnMeeting(req, res) {
  const meeting = await findMeeting(readId(req.params.id));
  if (!meeting) {
    res.status(404).json({ message: "Meeting not found." });
    return null;
  }
  if (meeting.organizer_id !== req.user.id) {
    res.status(403).json({ message: "Only the organizer can change the participants." });
    return null;
  }
  if (meeting.status === "cancelled") {
    res.status(400).json({ message: "This meeting is cancelled." });
    return null;
  }
  if (hasStarted(meeting)) {
    res.status(400).json({ message: "This meeting has already started." });
    return null;
  }
  return meeting;
}

// GET /api/meetings/:id/participants - organizer or participant
router.get("/", async (req, res) => {
  const meeting = await findMeeting(readId(req.params.id));
  if (!meeting) {
    return res.status(404).json({ message: "Meeting not found." });
  }
  if (!(await canSeeMeeting(meeting, req.user.id))) {
    return res.status(403).json({ message: "You are not invited to this meeting." });
  }
  res.json({ participants: await listParticipants(meeting) });
});

const inviteRules = [
  body("userIds").isArray({ min: 1, max: 50 }).withMessage("Choose at least one person.").bail(),
  body("userIds.*").isInt({ min: 1 }).withMessage("User id is not valid.").toInt(),
];

// POST /api/meetings/:id/participants - invite people (organizer only)
router.post("/", inviteRules, async (req, res) => {
  const result = validationResult(req);
  if (!result.isEmpty()) return sendValidationErrors(result, res);

  const meeting = await loadOwnMeeting(req, res);
  if (!meeting) return;

  const userIds = [...new Set(req.body.userIds)];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Lock the meeting row, so two invites at the same moment cannot both pass the capacity check
    await client.query("SELECT id FROM meetings WHERE id = $1 FOR UPDATE", [meeting.id]);

    // Every id must belong to a real user
    const users = await client.query("SELECT id, name FROM users WHERE id = ANY($1::int[])", [userIds]);
    if (users.rowCount !== userIds.length) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: "Some of the chosen people were not found." });
    }

    // People who are already invited are skipped
    const existing = await client.query(
      "SELECT user_id FROM meeting_participants WHERE meeting_id = $1",
      [meeting.id]
    );
    const alreadyInvited = new Set(existing.rows.map((row) => row.user_id));
    const newIds = userIds.filter((id) => !alreadyInvited.has(id));

    // Business rule: the room must fit everyone who has not declined
    if (meeting.room_id && newIds.length > 0) {
      const attendees = await countAttendees(client, meeting.id);
      if (attendees + newIds.length > meeting.room_capacity) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          message:
            meeting.room_name + " fits " + meeting.room_capacity + " people. With these invites the meeting would have " +
            (attendees + newIds.length) + ".",
        });
      }
    }

    for (const userId of newIds) {
      await client.query(
        "INSERT INTO meeting_participants (meeting_id, user_id, response) VALUES ($1, $2, 'pending')",
        [meeting.id, userId]
      );
    }

    // Warning only: new invitees who already accepted another meeting at this time.
    // Only the names are sent: the other meeting may be private (proposal 3.11).
    let conflicts = [];
    if (newIds.length > 0) {
      const busy = await client.query(
        "SELECT u.id, u.name FROM users u " +
          "WHERE u.id = ANY($1::int[]) AND EXISTS (" +
          "SELECT 1 FROM meeting_participants p JOIN meetings m ON m.id = p.meeting_id " +
          "WHERE p.user_id = u.id AND p.response = 'accepted' AND m.status = 'scheduled' " +
          "AND m.id <> $2 AND m.start_time < $4 AND m.end_time > $3) " +
          "ORDER BY u.name",
        [newIds, meeting.id, meeting.start_time, meeting.end_time]
      );
      conflicts = busy.rows.map((row) => ({ userId: row.id, name: row.name }));
    }

    await client.query("COMMIT");

    res.status(201).json({ participants: await listParticipants(meeting), conflicts });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// DELETE /api/meetings/:id/participants/:userId - remove someone (organizer only)
router.delete("/:userId", async (req, res) => {
  const meeting = await loadOwnMeeting(req, res);
  if (!meeting) return;

  const userId = readId(req.params.userId);
  if (userId === meeting.organizer_id) {
    return res.status(400).json({ message: "The organizer cannot be removed from the meeting." });
  }

  const removed = await pool.query(
    "DELETE FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2",
    [meeting.id, userId]
  );
  if (removed.rowCount === 0) {
    return res.status(404).json({ message: "This person is not invited to the meeting." });
  }

  // A removed person cannot present an agenda item any more
  await pool.query(
    "UPDATE agenda_items SET presenter_id = NULL WHERE meeting_id = $1 AND presenter_id = $2",
    [meeting.id, userId]
  );

  res.json({ participants: await listParticipants(meeting) });
});

export default router;