import express from "express";
import { body, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

// mergeParams: lets this router read :id from /api/meetings/:id/agenda
const router = express.Router({ mergeParams: true });

router.use(requireAuth);

const MAX_ITEM_MINUTES = 480;

// Reads an id from the address; returns null if it is not a positive whole number
function readId(value) {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

// Sends a 400 response if express-validator found problems in the request
function handleValidation(req, res, next) {
    const result = validationResult(req);
    if (!result.isEmpty()) {
        return res.status(400).json({
            message: "Please check the form fields.",
            errors: result.array().map((error) => ({ field: error.path, message: error.msg })),
        });
    }
    next();
}

// Loads the meeting from :id and checks who may use it.
// forChange = true: only the organizer, and only while the meeting is scheduled and not over.
// Sends the error response itself and returns null if something is wrong.
async function loadMeeting(req, res, forChange) {
    const id = readId(req.params.id);
    const result = id
        ? await pool.query(
            "SELECT id, organizer_id, start_time, end_time, status, " +
            "EXTRACT(EPOCH FROM (end_time - start_time))::int / 60 AS length_min " +
            "FROM meetings WHERE id = $1",
            [id]
        )
        : { rows: [] };
    const meeting = result.rows[0];

    if (!meeting) {
        res.status(404).json({ message: "Meeting not found." });
        return null;
    }

    if (forChange) {
        if (meeting.organizer_id !== req.user.id) {
            res.status(403).json({ message: "Only the organizer can change the agenda." });
            return null;
        }
        if (meeting.status === "cancelled") {
            res.status(400).json({ message: "This meeting is cancelled." });
            return null;
        }
        if (new Date(meeting.end_time) <= new Date()) {
            res.status(400).json({ message: "This meeting is over." });
            return null;
        }
        return meeting;
    }

    // Reading: the organizer or any invited person
    if (meeting.organizer_id !== req.user.id) {
        const invited = await pool.query(
            "SELECT 1 FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2",
            [meeting.id, req.user.id]
        );
        if (invited.rowCount === 0) {
            res.status(403).json({ message: "You are not invited to this meeting." });
            return null;
        }
    }
    return meeting;
}

// All items of a meeting in order, with the presenter's name and the total length
async function listItems(db, meetingId) {
    const result = await db.query(
        "SELECT a.id, a.title, a.duration_min, a.material_url, a.order_no, " +
        "u.id AS presenter_id, u.name AS presenter_name " +
        "FROM agenda_items a LEFT JOIN users u ON u.id = a.presenter_id " +
        "WHERE a.meeting_id = $1 ORDER BY a.order_no, a.id",
        [meetingId]
    );
    const items = result.rows.map(toItem);
    const totalMin = items.reduce((sum, item) => sum + item.durationMin, 0);
    return { items, totalMin };
}

function toItem(row) {
    return {
        id: row.id,
        title: row.title,
        presenter: row.presenter_id ? { id: row.presenter_id, name: row.presenter_name } : null,
        durationMin: row.duration_min,
        materialUrl: row.material_url,
        orderNo: row.order_no,
    };
}

async function findItem(db, meetingId, itemId) {
    const result = await db.query(
        "SELECT a.id, a.title, a.duration_min, a.material_url, a.order_no, " +
        "u.id AS presenter_id, u.name AS presenter_name " +
        "FROM agenda_items a LEFT JOIN users u ON u.id = a.presenter_id " +
        "WHERE a.meeting_id = $1 AND a.id = $2",
        [meetingId, itemId]
    );
    return result.rows[0] || null;
}

// Checks the business rules for a new or changed item.
// Returns an error message, or null if everything is fine.
async function checkItem(db, meeting, data, itemId) {
    // The presenter must be invited to the meeting
    if (data.presenterId) {
        const invited = await db.query(
            "SELECT 1 FROM meeting_participants WHERE meeting_id = $1 AND user_id = $2",
            [meeting.id, data.presenterId]
        );
        if (invited.rowCount === 0) {
            return "The presenter must be invited to the meeting first.";
        }
    }

    // All items together must fit into the meeting
    const others = await db.query(
        "SELECT COALESCE(SUM(duration_min), 0)::int AS total FROM agenda_items " +
        "WHERE meeting_id = $1 AND ($2::int IS NULL OR id <> $2)",
        [meeting.id, itemId || null]
    );
    const total = others.rows[0].total + data.durationMin;
    if (total > meeting.length_min) {
        return (
            "The agenda would take " + total + " minutes, but the meeting is only " +
            meeting.length_min + " minutes long."
        );
    }
    return null;
}

// Numbers the items 1, 2, 3 ... again (after a delete)
async function renumber(db, meetingId) {
    await db.query(
        "UPDATE agenda_items a SET order_no = s.new_no FROM (" +
        "SELECT id, ROW_NUMBER() OVER (ORDER BY order_no, id) AS new_no " +
        "FROM agenda_items WHERE meeting_id = $1) s " +
        "WHERE a.id = s.id",
        [meetingId]
    );
}

const itemRules = [
    body("title").trim().notEmpty().withMessage("Title is required.")
        .isLength({ max: 150 }).withMessage("Title is too long."),
    body("durationMin").isInt({ min: 1, max: MAX_ITEM_MINUTES })
        .withMessage("Duration must be between 1 and " + MAX_ITEM_MINUTES + " minutes.").toInt(),
    body("presenterId").optional({ values: "falsy" }).isInt({ min: 1 })
        .withMessage("Choose a valid presenter.").toInt(),
    body("materialUrl").optional({ values: "falsy" }).trim()
        .isURL({ require_protocol: true, protocols: ["http", "https"] })
        .withMessage("The link must start with http:// or https://"),
];

// Runs "work" inside a transaction that locks the meeting row,
// so two changes at the same moment cannot both pass the total length check
async function inTransaction(meetingId, work) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query("SELECT id FROM meetings WHERE id = $1 FOR UPDATE", [meetingId]);
        const result = await work(client);
        await client.query(result && result.error ? "ROLLBACK" : "COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

// GET /api/meetings/:id/agenda - organizer or participant
router.get("/", async (req, res) => {
    const meeting = await loadMeeting(req, res, false);
    if (!meeting) return;
    res.json(await listItems(pool, meeting.id));
});

// POST /api/meetings/:id/agenda - add an item at the end (organizer only)
router.post("/", itemRules, handleValidation, async (req, res) => {
    const meeting = await loadMeeting(req, res, true);
    if (!meeting) return;

    const result = await inTransaction(meeting.id, async (client) => {
        const problem = await checkItem(client, meeting, req.body, null);
        if (problem) return { error: problem };

        const inserted = await client.query(
            "INSERT INTO agenda_items (meeting_id, title, presenter_id, duration_min, material_url, order_no) " +
            "VALUES ($1, $2, $3, $4, $5, " +
            "(SELECT COALESCE(MAX(order_no), 0) + 1 FROM agenda_items WHERE meeting_id = $1)) " +
            "RETURNING id",
            [meeting.id, req.body.title, req.body.presenterId || null, req.body.durationMin, req.body.materialUrl || null]
        );
        return { item: toItem(await findItem(client, meeting.id, inserted.rows[0].id)) };
    });

    if (result.error) return res.status(400).json({ message: result.error });
    res.status(201).json({ item: result.item });
});

// PUT /api/meetings/:id/agenda/:itemId - change an item (organizer only)
router.put("/:itemId", itemRules, handleValidation, async (req, res) => {
    const meeting = await loadMeeting(req, res, true);
    if (!meeting) return;
    const itemId = readId(req.params.itemId);

    const result = await inTransaction(meeting.id, async (client) => {
        if (!itemId || !(await findItem(client, meeting.id, itemId))) {
            return { error: "Agenda item not found.", status: 404 };
        }
        const problem = await checkItem(client, meeting, req.body, itemId);
        if (problem) return { error: problem };

        await client.query(
            "UPDATE agenda_items SET title = $1, presenter_id = $2, duration_min = $3, material_url = $4 " +
            "WHERE id = $5 AND meeting_id = $6",
            [req.body.title, req.body.presenterId || null, req.body.durationMin, req.body.materialUrl || null, itemId, meeting.id]
        );
        return { item: toItem(await findItem(client, meeting.id, itemId)) };
    });

    if (result.error) return res.status(result.status || 400).json({ message: result.error });
    res.json({ item: result.item });
});

// DELETE /api/meetings/:id/agenda/:itemId - remove an item (organizer only)
router.delete("/:itemId", async (req, res) => {
    const meeting = await loadMeeting(req, res, true);
    if (!meeting) return;
    const itemId = readId(req.params.itemId);

    const result = await inTransaction(meeting.id, async (client) => {
        const removed = await client.query(
            "DELETE FROM agenda_items WHERE id = $1 AND meeting_id = $2",
            [itemId, meeting.id]
        );
        if (removed.rowCount === 0) return { error: "Agenda item not found.", status: 404 };
        await renumber(client, meeting.id);
        return listItems(client, meeting.id);
    });

    if (result.error) return res.status(result.status).json({ message: result.error });
    res.json(result);
});

// PATCH /api/meetings/:id/agenda/:itemId/move - move an item up or down (organizer only)
router.patch(
    "/:itemId/move",
    body("direction").isIn(["up", "down"]).withMessage("Direction must be up or down."),
    handleValidation,
    async (req, res) => {
        const meeting = await loadMeeting(req, res, true);
        if (!meeting) return;
        const itemId = readId(req.params.itemId);

        const result = await inTransaction(meeting.id, async (client) => {
            const item = itemId ? await findItem(client, meeting.id, itemId) : null;
            if (!item) return { error: "Agenda item not found.", status: 404 };

            // The neighbour above (up) or below (down) swaps places with this item
            const up = req.body.direction === "up";
            const neighbour = await client.query(
                "SELECT id, order_no FROM agenda_items WHERE meeting_id = $1 AND order_no " +
                (up ? "<" : ">") + " $2 ORDER BY order_no " + (up ? "DESC" : "ASC") + " LIMIT 1",
                [meeting.id, item.order_no]
            );

            // Already first (or last): nothing to move
            if (neighbour.rowCount > 0) {
                const other = neighbour.rows[0];
                await client.query("UPDATE agenda_items SET order_no = $1 WHERE id = $2", [other.order_no, item.id]);
                await client.query("UPDATE agenda_items SET order_no = $1 WHERE id = $2", [item.order_no, other.id]);
            }
            return listItems(client, meeting.id);
        });

        if (result.error) return res.status(result.status).json({ message: result.error });
        res.json(result);
    }
);

export default router;