import express from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// GET /api/action-items - my tasks across all meetings (My Action Items page)
router.get("/", requireAuth, async (req, res) => {
  const result = await pool.query(
    "SELECT a.id, a.description, a.status, to_char(a.due_date, 'YYYY-MM-DD') AS due_date, " +
      "m.id AS meeting_id, m.title AS meeting_title, m.start_time AS meeting_start " +
      "FROM action_items a JOIN meetings m ON m.id = a.meeting_id " +
      "WHERE a.assignee_id = $1 " +
      // Tasks with a due date first (earliest first), then the rest
      "ORDER BY a.due_date NULLS LAST, a.created_at",
    [req.user.id]
  );

  res.json({
    actionItems: result.rows.map((row) => ({
      id: row.id,
      description: row.description,
      dueDate: row.due_date,
      status: row.status,
      meeting: { id: row.meeting_id, title: row.meeting_title, startTime: row.meeting_start },
    })),
  });
});

export default router;