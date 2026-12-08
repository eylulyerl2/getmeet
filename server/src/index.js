import "dotenv/config";
import express from "express";
import cors from "cors";
import { pool } from "./db.js";
import authRouter from "./routes/auth.js";
import departmentsRouter from "./routes/departments.js";
import meetingsRouter from "./routes/meetings.js";
import agendaRouter from "./routes/agenda.js";
import roomsRouter from "./routes/rooms.js";
import locationsRouter from "./routes/locations.js";
import adminRouter from "./routes/admin.js";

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

// API routes
app.use("/api/auth", authRouter);
app.use("/api/departments", departmentsRouter);
app.use("/api/meetings/:id/agenda", agendaRouter);
app.use("/api/meetings", meetingsRouter);
app.use("/api/rooms", roomsRouter);
app.use("/api/locations", locationsRouter);
app.use("/api/admin", adminRouter);

// Any other address under the API
app.use((req, res) => {
  res.status(404).json({ message: "Not found" });
});

// Error handler: catches every unexpected error (e.g. invalid JSON in the request).
// The details are only written to the server terminal, never sent to the browser.
// Express knows this is an error handler because it has 4 parameters.
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  console.error(error);
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ message: "The request body is not valid JSON." });
  }
  res.status(500).json({ message: "Something went wrong. Please try again." });
});

const port = process.env.PORT || 4000;

app.listen(port, () => {
  console.log("GetMeet API running on http://localhost:" + port);
});