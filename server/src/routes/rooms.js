import express from "express";
import { query, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.use(requireAuth);

const availableRules = [
  query("start").isISO8601().withMessage("Start time is not valid."),
  query("end").isISO8601().withMessage("End time is not valid.").bail()
    .custom((value, { req }) => new Date(value) > new Date(req.query.start))
    .withMessage("The end time must be after the start time."),
  query("excludeMeetingId").optional({ values: "falsy" }).isInt({ min: 1 })
    .withMessage("Meeting id is not valid.").toInt(),
];

// GET /api/rooms/available?start=...&end=...&excludeMeetingId=...
// Rooms that have no scheduled meeting overlapping the given time.
// excludeMeetingId is used while editing, so the meeting does not block its own room.
router.get("/available", availableRules, async (req, res) => {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    return res.status(400).json({
      message: "Please check the time range.",
      errors: result.array().map((error) => ({ field: error.path, message: error.msg })),
    });
  }

  const { start, end } = req.query;
  const excludeMeetingId = req.query.excludeMeetingId || null;

  const rooms = await pool.query(
    "SELECT r.id, r.name, r.capacity, r.has_projector, r.has_screen, r.has_whiteboard, " +
      "f.floor_number, b.name AS building_name " +
      "FROM rooms r " +
      "JOIN floors f ON f.id = r.floor_id " +
      "JOIN buildings b ON b.id = f.building_id " +
      "WHERE NOT EXISTS (" +
      "SELECT 1 FROM meetings m WHERE m.room_id = r.id AND m.status = 'scheduled' " +
      "AND m.start_time < $2 AND m.end_time > $1 AND ($3::int IS NULL OR m.id <> $3)) " +
      "ORDER BY b.name, f.floor_number, r.name",
    [start, end, excludeMeetingId]
  );

  res.json({
    rooms: rooms.rows.map((row) => ({
      id: row.id,
      name: row.name,
      capacity: row.capacity,
      floorNumber: row.floor_number,
      buildingName: row.building_name,
      hasProjector: row.has_projector,
      hasScreen: row.has_screen,
      hasWhiteboard: row.has_whiteboard,
    })),
  });
});

export default router;