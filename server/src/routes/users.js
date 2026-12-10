import express from "express";
import { query, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import { sendValidationErrors } from "../lib/meetings.js";

const router = express.Router();

// GET /api/users?search=ali - find colleagues to invite (any logged-in user)
router.get(
  "/",
  requireAuth,
  query("search").trim().isLength({ min: 1, max: 100 }).withMessage("Type a name or email."),
  async (req, res) => {
    const result = validationResult(req);
    if (!result.isEmpty()) return sendValidationErrors(result, res);

    // % and _ have a special meaning in LIKE, so they are escaped and searched as normal characters
    const text = req.query.search.replace(/[\\%_]/g, (char) => "\\" + char);

    const users = await pool.query(
      "SELECT u.id, u.name, u.email, d.name AS department_name " +
        "FROM users u LEFT JOIN departments d ON d.id = u.department_id " +
        "WHERE u.name ILIKE $1 OR u.email ILIKE $1 " +
        "ORDER BY u.name LIMIT 10",
      ["%" + text + "%"]
    );

    res.json({
      users: users.rows.map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        departmentName: row.department_name,
      })),
    });
  }
);

export default router;