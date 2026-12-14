import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { pool } from "./db.js";
import authRouter from "./routes/auth.js";
import departmentsRouter from "./routes/departments.js";
import meetingsRouter from "./routes/meetings.js";
import participantsRouter from "./routes/participants.js";
import agendaRouter from "./routes/agenda.js";
import invitationsRouter from "./routes/invitations.js";
import usersRouter from "./routes/users.js";
import roomsRouter from "./routes/rooms.js";
import locationsRouter from "./routes/locations.js";
import adminRouter from "./routes/admin.js";
import holidaysRouter from "./routes/holidays.js";
import actionsRouter from "./routes/actions.js";
import actionItemsRouter from "./routes/actionItems.js";
import dashboardRouter from "./routes/dashboard.js";

// Security: refuse to start with a missing or short JWT secret,
// because a weak secret would let someone forge login tokens
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET in server/.env must be at least 32 characters long.");
  process.exit(1);
}

const app = express();

// Security headers (for example: no "X-Powered-By: Express", no sniffing of content types)
app.use(helmet());

// Allow requests only from our React app
app.use(cors({ origin: process.env.CLIENT_ORIGIN }));

// Read JSON request bodies (e.g. { "email": "...", "password": "..." }).
// The size limit stops very large requests that could slow the server down.
app.use(express.json({ limit: "100kb" }));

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
app.use("/api/meetings/:id/participants", participantsRouter);
app.use("/api/meetings/:id/agenda", agendaRouter);
app.use("/api/meetings/:id/actions", actionsRouter);
app.use("/api/meetings", meetingsRouter);
app.use("/api/invitations", invitationsRouter);
app.use("/api/users", usersRouter);
app.use("/api/rooms", roomsRouter);
app.use("/api/locations", locationsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/holidays", holidaysRouter);
app.use("/api/action-items", actionItemsRouter);
app.use("/api/dashboard", dashboardRouter);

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
  if (error.type === "entity.too.large") {
    return res.status(413).json({ message: "The request is too large." });
  }
  res.status(500).json({ message: "Something went wrong. Please try again." });
});

const port = process.env.PORT || 4000;

app.listen(port, () => {
  console.log("GetMeet API running on http://localhost:" + port);
});