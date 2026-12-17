import express from "express";
import { body, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import {
  MEETING_COLUMNS,
  MEETING_FROM,
  toListItem,
  toDetail,
  readId,
  findMeeting,
  canSeeMeeting,
  hasStarted,
  findAcceptedOverlap,
  countAttendees,
  sendValidationErrors,
} from "../lib/meetings.js";

const router = express.Router();

// Every meeting endpoint needs a logged-in user
router.use(requireAuth);

const TYPES = ["online", "in_person", "hybrid"];
const PLATFORMS = ["Zoom", "Microsoft Teams", "Google Meet", "Other"];
const RESPONSES = ["accepted", "declined", "maybe"];
const MAX_HOURS = 8;

function handleValidation(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) return sendValidationErrors(result, res);
  next();
}

// Rules for creating and editing a meeting
const meetingRules = [
  body("title").trim().notEmpty().withMessage("Title is required.")
    .isLength({ max: 150 }).withMessage("Title is too long."),
  body("description").optional({ values: "null" }).isString().trim(),
  body("briefing").optional({ values: "null" }).isString().trim(),
  body("startTime").isISO8601().withMessage("Start time is not valid.").bail()
    .custom((value) => new Date(value) > new Date())
    .withMessage("The meeting must start in the future."),
  body("endTime").isISO8601().withMessage("End time is not valid.").bail()
    .custom((value, { req }) => new Date(value) > new Date(req.body.startTime))
    .withMessage("The meeting must end after it starts.").bail()
    .custom((value, { req }) => new Date(value) - new Date(req.body.startTime) <= MAX_HOURS * 3600000)
    .withMessage("A meeting can be at most " + MAX_HOURS + " hours long."),
  body("type").isIn(TYPES).withMessage("Choose a meeting type."),
  body("platform").optional({ values: "falsy" }).isIn(PLATFORMS)
    .withMessage("Choose a valid platform."),
  body("meetingLink").optional({ values: "falsy" }).trim()
    .isURL({ require_protocol: true }).withMessage("Enter a full link starting with https://"),
  body("roomId").optional({ values: "falsy" }).isInt({ min: 1 })
    .withMessage("Choose a valid room.").toInt(),
];

// Applies the location rules of each meeting type (proposal, section 3.4).
// Returns the cleaned values, or an error message.
function cleanLocation(data) {
  const needsRoom = data.type === "in_person" || data.type === "hybrid";
  const needsPlatform = data.type === "online" || data.type === "hybrid";

  if (needsRoom && !data.roomId) {
    return { error: "Choose a room for this meeting." };
  }
  if (needsPlatform && !data.platform) {
    return { error: "Choose a platform for this meeting." };
  }

  // Fields that do not belong to this type are cleared
  return {
    roomId: needsRoom ? data.roomId : null,
    platform: needsPlatform ? data.platform : null,
    meetingLink: needsPlatform ? data.meetingLink || null : null,
  };
}

// Checks inside a transaction that the room exists and is free at that time.
// "FOR UPDATE" locks the room row, so two people cannot book it at the same moment.
// Returns the room row, or an error with a status code.
async function checkRoom(client, roomId, startTime, endTime, meetingId) {
  const room = await client.query(
    "SELECT id, name, capacity FROM rooms WHERE id = $1 FOR UPDATE",
    [roomId]
  );
  if (room.rowCount === 0) {
    return { error: { status: 400, message: "Room not found." } };
  }

  // Two meetings overlap if one starts before the other ends and ends after it starts
  const conflict = await client.query(
    "SELECT 1 FROM meetings WHERE room_id = $1 AND status = 'scheduled' " +
      "AND start_time < $3 AND end_time > $2 AND ($4::int IS NULL OR id <> $4) LIMIT 1",
    [roomId, startTime, endTime, meetingId]
  );
  if (conflict.rowCount > 0) {
    return { error: { status: 409, message: "This room is already booked at that time." } };
  }
  return { room: room.rows[0] };
}

// GET /api/meetings - my meetings (organizer or participant) with my response
router.get("/", async (req, res) => {
  // One more join adds my own response (accepted, pending ...)
  const result = await pool.query(
    "SELECT " + MEETING_COLUMNS + ", mp.response AS my_response " + MEETING_FROM +
      "LEFT JOIN meeting_participants mp ON mp.meeting_id = m.id AND mp.user_id = $1 " +
      "WHERE m.organizer_id = $1 OR mp.user_id IS NOT NULL " +
      "ORDER BY m.start_time",
    [req.user.id]
  );
  res.json({ meetings: result.rows.map((row) => toListItem(row, req.user.id)) });
});

// GET /api/meetings/:id - one meeting
router.get("/:id", async (req, res) => {
  const meeting = await findMeeting(readId(req.params.id));
  if (!meeting) {
    return res.status(404).json({ message: "Meeting not found." });
  }
  if (!(await canSeeMeeting(meeting, req.user.id))) {
    return res.status(403).json({ message: "You are not invited to this meeting." });
  }

  res.json({ meeting: toDetail(meeting) });
});

// POST /api/meetings - create a meeting
router.post("/", meetingRules, handleValidation, async (req, res) => {
  const data = req.body;
  const location = cleanLocation(data);
  if (location.error) {
    return res.status(400).json({ message: location.error });
  }

  // Business rule: the organizer cannot be in two meetings at the same time
  const busy = await findAcceptedOverlap(pool, req.user.id, data.startTime, data.endTime, null);
  if (busy) {
    return res.status(409).json({ message: "You already have a meeting at this time: " + busy.title + "." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (location.roomId) {
      const check = await checkRoom(client, location.roomId, data.startTime, data.endTime, null);
      if (check.error) {
        await client.query("ROLLBACK");
        return res.status(check.error.status).json({ message: check.error.message });
      }
    }

    const inserted = await client.query(
      "INSERT INTO meetings (title, description, briefing, organizer_id, start_time, end_time, " +
        "type, platform, meeting_link, room_id) " +
        "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id",
      [
        data.title,
        data.description || null,
        data.briefing || null,
        req.user.id,
        data.startTime,
        data.endTime,
        data.type,
        location.platform,
        location.meetingLink,
        location.roomId,
      ]
    );
    const meetingId = inserted.rows[0].id;

    // The organizer is also a participant, so the meeting shows up in their lists
    await client.query(
      "INSERT INTO meeting_participants (meeting_id, user_id, response) VALUES ($1, $2, 'accepted')",
      [meetingId, req.user.id]
    );

    await client.query("COMMIT");

    const meeting = await findMeeting(meetingId);
    res.status(201).json({ meeting: toDetail(meeting) });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// PUT /api/meetings/:id - edit a meeting (organizer only)
router.put("/:id", meetingRules, handleValidation, async (req, res) => {
  const existing = await findMeeting(readId(req.params.id));
  if (!existing) {
    return res.status(404).json({ message: "Meeting not found." });
  }
  if (existing.organizer_id !== req.user.id) {
    return res.status(403).json({ message: "Only the organizer can edit this meeting." });
  }
  if (existing.status === "cancelled") {
    return res.status(400).json({ message: "A cancelled meeting cannot be edited." });
  }
  if (hasStarted(existing)) {
    return res.status(400).json({ message: "A meeting that has already started cannot be edited." });
  }

  const id = existing.id;
  const data = req.body;
  const location = cleanLocation(data);
  if (location.error) {
    return res.status(400).json({ message: location.error });
  }

  const timeChanged =
    new Date(data.startTime).getTime() !== new Date(existing.start_time).getTime() ||
    new Date(data.endTime).getTime() !== new Date(existing.end_time).getTime();

  if (timeChanged) {
    const busy = await findAcceptedOverlap(pool, req.user.id, data.startTime, data.endTime, id);
    if (busy) {
      return res.status(409).json({ message: "You already have a meeting at this time: " + busy.title + "." });
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Business rule: the agenda must still fit when the meeting gets shorter.
    // The meeting row is locked, so no agenda item can be added at the same moment.
    if (timeChanged) {
      await client.query("SELECT id FROM meetings WHERE id = $1 FOR UPDATE", [id]);
      const agenda = await client.query(
        "SELECT COALESCE(SUM(duration_min), 0)::int AS total FROM agenda_items WHERE meeting_id = $1",
        [id]
      );
      const newLength = Math.round((new Date(data.endTime) - new Date(data.startTime)) / 60000);
      if (agenda.rows[0].total > newLength) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          message:
            "The agenda takes " + agenda.rows[0].total + " minutes, but the meeting would only be " +
            newLength + " minutes long. Shorten the agenda first.",
        });
      }
    }

    if (location.roomId) {
      // The meeting's own time slot must not count as a conflict
      const check = await checkRoom(client, location.roomId, data.startTime, data.endTime, id);
      if (check.error) {
        await client.query("ROLLBACK");
        return res.status(check.error.status).json({ message: check.error.message });
      }

      // Business rule: the room must fit everyone who has not declined
      const attendees = await countAttendees(client, id);
      if (attendees > check.room.capacity) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          message:
            check.room.name + " fits " + check.room.capacity + " people, but this meeting has " +
            attendees + " participants.",
        });
      }
    }

    await client.query(
      "UPDATE meetings SET title = $1, description = $2, briefing = $3, start_time = $4, " +
        "end_time = $5, type = $6, platform = $7, meeting_link = $8, room_id = $9 WHERE id = $10",
      [
        data.title,
        data.description || null,
        data.briefing || null,
        data.startTime,
        data.endTime,
        data.type,
        location.platform,
        location.meetingLink,
        location.roomId,
        id,
      ]
    );

    // Business rule: a new time needs a new answer from everyone except the organizer
    if (timeChanged) {
      await client.query(
        "UPDATE meeting_participants SET response = 'pending' WHERE meeting_id = $1 AND user_id <> $2",
        [id, req.user.id]
      );
    }

    await client.query("COMMIT");

    const meeting = await findMeeting(id);
    res.json({ meeting: toDetail(meeting) });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

// PUT /api/meetings/:id/notes - save the meeting notes (organizer, once the meeting has started)
router.put(
  "/:id/notes",
  body("notes").optional({ values: "null" }).isString().withMessage("Notes must be text.")
    .isLength({ max: 5000 }).withMessage("The notes are too long (max 5000 characters)."),
  handleValidation,
  async (req, res) => {
    const meeting = await findMeeting(readId(req.params.id));
    if (!meeting) {
      return res.status(404).json({ message: "Meeting not found." });
    }
    if (meeting.organizer_id !== req.user.id) {
      return res.status(403).json({ message: "Only the organizer can write the notes." });
    }
    if (meeting.status === "cancelled") {
      return res.status(400).json({ message: "This meeting is cancelled." });
    }
    if (!hasStarted(meeting)) {
      return res.status(400).json({ message: "Notes can be added once the meeting has started." });
    }

    // Empty notes are saved as NULL
    const notes = (req.body.notes || "").trim() || null;
    await pool.query("UPDATE meetings SET notes = $1 WHERE id = $2", [notes, meeting.id]);
    res.json({ notes });
  }
);

// PATCH /api/meetings/:id/cancel - cancel a meeting (organizer only)
router.patch("/:id/cancel", async (req, res) => {
  const existing = await findMeeting(readId(req.params.id));
  if (!existing) {
    return res.status(404).json({ message: "Meeting not found." });
  }
  if (existing.organizer_id !== req.user.id) {
    return res.status(403).json({ message: "Only the organizer can cancel this meeting." });
  }
  if (existing.status === "cancelled") {
    return res.status(400).json({ message: "This meeting is already cancelled." });
  }

  await pool.query("UPDATE meetings SET status = 'cancelled' WHERE id = $1", [existing.id]);
  const meeting = await findMeeting(existing.id);
  res.json({ meeting: toDetail(meeting) });
});

// PATCH /api/meetings/:id/response - answer an invitation (invited people only)
router.patch(
  "/:id/response",
  body("response").isIn(RESPONSES).withMessage("Choose accepted, declined or maybe."),
  handleValidation,
  async (req, res) => {
    const meeting = await findMeeting(readId(req.params.id));
    if (!meeting) {
      return res.status(404).json({ message: "Meeting not found." });
    }
    if (meeting.organizer_id === req.user.id) {
      return res.status(400).json({ message: "As the organizer you always attend your meeting." });
    }

    const invited = await pool.query(
      "SELECT 1 FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2",
      [meeting.id, req.user.id]
    );
    if (invited.rowCount === 0) {
      return res.status(403).json({ message: "You are not invited to this meeting." });
    }
    if (meeting.status === "cancelled") {
      return res.status(400).json({ message: "This meeting is cancelled." });
    }
    if (hasStarted(meeting)) {
      return res.status(400).json({ message: "This meeting has already started." });
    }

    // Business rule: nobody can accept two meetings at the same time
    if (req.body.response === "accepted") {
      const busy = await findAcceptedOverlap(pool, req.user.id, meeting.start_time, meeting.end_time, meeting.id);
      if (busy) {
        return res.status(409).json({ message: "You already have a meeting at this time: " + busy.title + "." });
      }
    }

    await pool.query(
      "UPDATE meeting_participants SET response = $1 WHERE meeting_id = $2 AND user_id = $3",
      [req.body.response, meeting.id, req.user.id]
    );
    res.json({ response: req.body.response });
  }
);

export default router;