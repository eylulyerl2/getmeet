import "dotenv/config";
import express from "express";
import cors from "cors";
import { pool } from "./db.js";

const app = express();

// Allow requests only from our React app
app.use(cors({ origin: process.env.CLIENT_ORIGIN }));

// Read JSON request bodies (e.g. { "email": "...", "password": "..." })
app.use(express.json());

// Health check: shows that the server runs and can reach the database
app.get("/api/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS time");
    res.json({ status: "ok", database: "connected", time: result.rows[0].time });
  } catch (error) {
    console.error(error);
    res.status(500).json({ status: "error", database: "not connected" });
  }
});

// Any other address under the API
app.use((req, res) => {
  res.status(404).json({ message: "Not found" });
});

const port = process.env.PORT || 4000;

app.listen(port, () => {
  console.log("GetMeet API running on http://localhost:" + port);
});