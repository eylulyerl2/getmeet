import express from "express";
import { pool } from "../db.js";

const router = express.Router();

// GET /api/departments
// Public: the Register page needs the list before the user has an account
router.get("/", async (req, res) => {
  try {
    const result = await pool.query("SELECT id, name FROM departments ORDER BY name");
    res.json({ departments: result.rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

export default router;