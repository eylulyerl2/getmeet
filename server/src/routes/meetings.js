import express from "express";
import { body, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// Every meeting endpoint needs a logged-in user
router.use(requireAuth);

const TYPES = ["online", "in_person", "hybrid"];
const PLATFORMS = ["Zoom", "Microsoft Teams", "Google Meet", "Other"];

// The same joins are used by the list and the detail query:
// meeting -> room -> floor -> building, and the organizer's name
const MEETING_SELECT =
  "SELECT m.id, m.title, m.description, m.briefing, m.start_time, m.end_time, m.type, " +
  "m.platform, m.meeting_link, m.notes, m.status, m.organizer_id, " +
  "u.name AS organizer_name, " +
  "r.id AS room_id, r.name AS room_name, r.capacity AS room_capacity, " +
  "f.floor_number, b.name AS building_name " +
  "FROM meetings m " +
  "JOIN users u ON u.id = m.organizer_id " +
  "LEFT JOIN rooms r ON r.id = m.room_id " +
  "LEFT JOIN floors f ON f.id = r.floor_id " +
  "LEFT JOIN buildings b ON b.id = f.building_id ";

// Sends a 400 response if express-validator found problems in the request
function handleValidation(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    return res.status(400).json({
      message: "Please check the form fields.",
      errors: result.array().map((error) => ({ field: error.path, message: error.msg })),
    });
  }
  next();
}

// Database row -> short object for the meeting list
function toListItem(row, userId) {
  return {
    id: row.id,
    title: row.title,
    startTime: row.start_time,
    endTime: row.end_time,
    type: row.type,
    status: row.status,
    platform: row.platform,
    roomName: row.room_name,
    buildingName: row.building_name,
    isOrganizer: row.organizer_id === userId,
  };
}

// Database row -> full object for the meeting detail page
function toDetail(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    briefing: row.briefing,
    startTime: row.start_time,
    endTime: row.end_time,
    type: row.type,
    platform: row.platform,
    meetingLink: row.meeting_link,
    notes: row.notes,
    status: row.status,
    organizer: { id: row.organizer_id, name: row.organizer_name },
    room: row.room_id
      ? {
          id: row.room_id,
          name: row.room_name,
          floorNumber: row.floor_number,
          buildingName: row.building_name,
          capacity: row.room_capacity,
        }
      : null,
  };
}

// Is this user the organizer or a participant of the meeting?
async function canSeeMeeting(meeting, userId) {
  if (meeting.organizer_id === userId) return true;
  const result = await pool.query(
    "SELECT 1 FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2",
    [meeting.id, userId]
  );
  return result.rowCount > 0;
}

async function findMeeting(id) {
  const result = await pool.query(MEETING_SELECT + "WHERE m.id = $1", [id]);
  return result.rows[0] || null;
}

// Rules for creating and editing a meeting
const meetingRules = [
  body("title").trim().notEmpty().withMessage("Title is required.")
    .isLength({ max: 150 }).withMessage("Title is too long."),
  body("description").optional({ values: "null" }).isString().trim(),
  body("briefing").optional({ values: "null" }).isString().trim(),
  body("startTime").isISO8601().withMessage("Start time is not valid."),
  body("endTime").isISO8601().withMessage("End time is not valid.").bail()
    .custom((value, { req }) => new Date(value) > new Date(req.body.startTime))
    .withMessage("The meeting must end after it starts."),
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
async function checkRoom(client, roomId, startTime, endTime, meetingId) {
  const room = await client.query("SELECT id FROM rooms WHERE id = $1 FOR UPDATE", [roomId]);
  if (room.rowCount === 0) {
    return { status: 400, message: "Room not found." };
  }

  // Two meetings overlap if one starts before the other ends and ends after it starts
  const conflict = await client.query(
    "SELECT 1 FROM meetings WHERE room_id = $1 AND status = 'scheduled' " +
      "AND start_time < $3 AND end_time > $2 AND ($4::int IS NULL OR id <> $4) LIMIT 1",
    [roomId, startTime, endTime, meetingId]
  );
  if (conflict.rowCount > 0) {
    return { status: 409, message: "This room is already booked at that time." };
  }
  return null;
}

// GET /api/meetings - my meetings (organizer or participant)
router.get("/", async (req, res) => {
  const result = await pool.query(
    MEETING_SELECT +
      "WHERE m.organizer_id = $1 OR EXISTS (" +
      "SELECT 1 FROM meeting_participants p WHERE p.meeting_id = m.id AND p.user_id = $1) " +
      "ORDER BY m.start_time",
    [req.user.id]
  );
  res.json({ meetings: result.rows.map((row) => toListItem(row, req.user.id)) });
});

// GET /api/meetings/:id - one meeting
router.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(404).json({ message: "Meeting not found." });
  }

  const meeting = await findMeeting(id);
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

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (location.roomId) {
      const problem = await checkRoom(client, location.roomId, data.startTime, data.endTime, null);
      if (problem) {
        await client.query("ROLLBACK");
        return res.status(problem.status).json({ message: problem.message });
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
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await findMeeting(id) : null;
  if (!existing) {
    return res.status(404).json({ message: "Meeting not found." });
  }
  if (existing.organizer_id !== req.user.id) {
    return res.status(403).json({ message: "Only the organizer can edit this meeting." });
  }
  if (existing.status === "cancelled") {
    return res.status(400).json({ message: "A cancelled meeting cannot be edited." });
  }

  const data = req.body;
  const location = cleanLocation(data);
  if (location.error) {
    return res.status(400).json({ message: location.error });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (location.roomId) {
      // The meeting's own time slot must not count as a conflict
      const problem = await checkRoom(client, location.roomId, data.startTime, data.endTime, id);
      if (problem) {
        await client.query("ROLLBACK");
        return res.status(problem.status).json({ message: problem.message });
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

// PATCH /api/meetings/:id/cancel - cancel a meeting (organizer only)
router.patch("/:id/cancel", async (req, res) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) && id > 0 ? await findMeeting(id) : null;
  if (!existing) {
    return res.status(404).json({ message: "Meeting not found." });
  }
  if (existing.organizer_id !== req.user.id) {
    return res.status(403).json({ message: "Only the organizer can cancel this meeting." });
  }
  if (existing.status === "cancelled") {
    return res.status(400).json({ message: "This meeting is already cancelled." });
  }

  await pool.query("UPDATE meetings SET status = 'cancelled' WHERE id = $1", [id]);
  const meeting = await findMeeting(id);
  res.json({ meeting: toDetail(meeting) });
});

export default router;