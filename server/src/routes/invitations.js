import express from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { MEETING_COLUMNS, MEETING_FROM, toListItem } from "../lib/meetings.js";

const router = express.Router();

// GET /api/invitations - meetings I have not answered yet (scheduled and not started)
router.get("/", requireAuth, async (req, res) => {
  const result = await pool.query(
    "SELECT " + MEETING_COLUMNS + ", mp.response AS my_response " + MEETING_FROM +
      "JOIN meeting_participants mp ON mp.meeting_id = m.id AND mp.user_id = $1 " +
      "WHERE mp.response = 'pending' AND m.status = 'scheduled' AND m.start_time > NOW() " +
      "ORDER BY m.start_time",
    [req.user.id]
  );
  res.json({ invitations: result.rows.map((row) => toListItem(row, req.user.id)) });
});

export default router;