import { pool } from "../db.js";

// Shared helpers for the meeting, participant and invitation routes

// Columns and joins used by every meeting query:
// meeting -> room -> floor -> building, and the organizer's name
export const MEETING_COLUMNS =
  "m.id, m.title, m.description, m.briefing, m.start_time, m.end_time, m.type, " +
  "m.platform, m.meeting_link, m.notes, m.status, m.organizer_id, " +
  "u.name AS organizer_name, " +
  "r.id AS room_id, r.name AS room_name, r.capacity AS room_capacity, " +
  "f.floor_number, b.name AS building_name";

export const MEETING_FROM =
  "FROM meetings m " +
  "JOIN users u ON u.id = m.organizer_id " +
  "LEFT JOIN rooms r ON r.id = m.room_id " +
  "LEFT JOIN floors f ON f.id = r.floor_id " +
  "LEFT JOIN buildings b ON b.id = f.building_id ";

export const MEETING_SELECT = "SELECT " + MEETING_COLUMNS + " " + MEETING_FROM;

// Database row -> short object for meeting lists
export function toListItem(row, userId) {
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
    myResponse: row.my_response || null,
  };
}

// Database row -> full object for the meeting detail page
export function toDetail(row) {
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

// Reads :id from the address; returns null if it is not a positive whole number
export function readId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function findMeeting(id) {
  if (!id) return null;
  const result = await pool.query(MEETING_SELECT + "WHERE m.id = $1", [id]);
  return result.rows[0] || null;
}

// Is this user the organizer or a participant of the meeting?
export async function canSeeMeeting(meeting, userId) {
  if (meeting.organizer_id === userId) return true;
  const result = await pool.query(
    "SELECT 1 FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2",
    [meeting.id, userId]
  );
  return result.rowCount > 0;
}

// Has the meeting already started?
export function hasStarted(meeting) {
  return new Date(meeting.start_time) <= new Date();
}

// Finds another scheduled meeting that this user has ACCEPTED and that overlaps the given time.
// meetingId (optional) is left out, so a meeting never conflicts with itself.
// "db" can be the pool or a client inside a transaction.
export async function findAcceptedOverlap(db, userId, startTime, endTime, meetingId) {
  const result = await db.query(
    "SELECT m.id, m.title FROM meetings m " +
      "JOIN meeting_participants p ON p.meeting_id = m.id " +
      "WHERE p.user_id = $1 AND p.response = 'accepted' AND m.status = 'scheduled' " +
      "AND m.start_time < $3 AND m.end_time > $2 AND ($4::int IS NULL OR m.id <> $4) " +
      "ORDER BY m.start_time LIMIT 1",
    [userId, startTime, endTime, meetingId || null]
  );
  return result.rows[0] || null;
}

// How many people will come: everyone except those who declined
export async function countAttendees(db, meetingId) {
  const result = await db.query(
    "SELECT COUNT(*)::int AS count FROM meeting_participants " +
      "WHERE meeting_id = $1 AND response <> 'declined'",
    [meetingId]
  );
  return result.rows[0].count;
}

// Sends a 400 response if express-validator found problems in the request
export function sendValidationErrors(result, res, message) {
  return res.status(400).json({
    message: message || "Please check the form fields.",
    errors: result.array().map((error) => ({ field: error.path, message: error.msg })),
  });
}