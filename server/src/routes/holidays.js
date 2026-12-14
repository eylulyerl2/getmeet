import express from "express";
import { query, validationResult } from "express-validator";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// Nager.Date Public Holiday API: free, no API key (proposal 3.7)
const HOLIDAY_API = process.env.HOLIDAY_API_URL || "https://date.nager.at/api/v3";
const COUNTRY = "TR";

// Holidays are kept in memory per year, so the external API is called
// only once per year and not on every request.
// Example: cache.get(2026) -> [{ date: "2026-10-29", name: "Republic Day", ... }, ...]
const cache = new Map();

async function holidaysOfYear(year) {
    if (cache.has(year)) return cache.get(year);

    const response = await fetch(HOLIDAY_API + "/PublicHolidays/" + year + "/" + COUNTRY, {
        signal: AbortSignal.timeout(5000), // do not wait forever if the API is slow
    });
    if (!response.ok) {
        throw new Error("Holiday API answered with status " + response.status);
    }
    const holidays = await response.json();
    cache.set(year, holidays);
    return holidays;
}

const dateRules = [
    query("date")
        .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage("Use the date format YYYY-MM-DD.").bail()
        .isISO8601({ strict: true }).withMessage("This date does not exist."),
];

// GET /api/holidays?date=2026-10-29 - is this date a Turkish public holiday?
// Answer: { date, holiday: { name, localName } } or { date, holiday: null }
router.get("/", requireAuth, dateRules, async (req, res) => {
    const result = validationResult(req);
    if (!result.isEmpty()) {
        return res.status(400).json({
            message: "Please check the date.",
            errors: result.array().map((error) => ({ field: error.path, message: error.msg })),
        });
    }

    const date = req.query.date;
    const year = Number(date.slice(0, 4));

    try {
        const holidays = await holidaysOfYear(year);
        const found = holidays.find((holiday) => holiday.date === date);
        res.json({
            date,
            holiday: found ? { name: found.name, localName: found.localName } : null,
        });
    } catch (error) {
        // The holiday check is only a warning, so the app keeps working without it.
        // The real error is logged on the server, the user gets a short message.
        console.error("Holiday API error:", error.message);
        res.status(503).json({ message: "Holiday information is not available right now." });
    }
});

export default router;