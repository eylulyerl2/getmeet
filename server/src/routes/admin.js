import express from "express";
import { body, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = express.Router();

// Every endpoint in this file is for admins only
router.use(requireAuth, requireRole("admin"));

// PostgreSQL error codes we handle on purpose
const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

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

// Reads the :id from the address; returns null if it is not a positive number
function readId(req) {
    const id = Number(req.params.id);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function toRoom(row) {
    return {
        id: row.id,
        floorId: row.floor_id,
        name: row.name,
        capacity: row.capacity,
        hasProjector: row.has_projector,
        hasScreen: row.has_screen,
        hasWhiteboard: row.has_whiteboard,
    };
}

// ---------- Buildings ----------

const buildingRules = [
    body("name").trim().notEmpty().withMessage("Building name is required.")
        .isLength({ max: 100 }).withMessage("Building name is too long."),
    body("address").optional({ values: "null" }).isString().trim()
        .isLength({ max: 255 }).withMessage("Address is too long."),
];

router.post("/buildings", buildingRules, handleValidation, async (req, res) => {
    try {
        const result = await pool.query(
            "INSERT INTO buildings (name, address) VALUES ($1, $2) RETURNING id, name, address",
            [req.body.name, req.body.address || null]
        );
        res.status(201).json({ building: result.rows[0] });
    } catch (error) {
        if (error.code === UNIQUE_VIOLATION) {
            return res.status(409).json({ message: "A building with this name already exists." });
        }
        throw error;
    }
});

router.put("/buildings/:id", buildingRules, handleValidation, async (req, res) => {
    const id = readId(req);
    try {
        const result = await pool.query(
            "UPDATE buildings SET name = $1, address = $2 WHERE id = $3 RETURNING id, name, address",
            [req.body.name, req.body.address || null, id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Building not found." });
        }
        res.json({ building: result.rows[0] });
    } catch (error) {
        if (error.code === UNIQUE_VIOLATION) {
            return res.status(409).json({ message: "A building with this name already exists." });
        }
        throw error;
    }
});

router.delete("/buildings/:id", async (req, res) => {
    const id = readId(req);
    try {
        // Floors and rooms are deleted with the building (ON DELETE CASCADE)
        const result = await pool.query("DELETE FROM buildings WHERE id = $1", [id]);
        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Building not found." });
        }
        res.status(204).end();
    } catch (error) {
        // A room in this building still has meetings (ON DELETE RESTRICT)
        if (error.code === FOREIGN_KEY_VIOLATION) {
            return res.status(409).json({
                message: "This building has rooms with meetings. Move or delete those meetings first.",
            });
        }
        throw error;
    }
});

// ---------- Floors ----------

const floorRules = [
    body("buildingId").isInt({ min: 1 }).withMessage("Choose a building.").toInt(),
    body("floorNumber").isInt({ min: -5, max: 200 }).withMessage("Enter a floor number.").toInt(),
];

router.post("/floors", floorRules, handleValidation, async (req, res) => {
    try {
        const result = await pool.query(
            "INSERT INTO floors (building_id, floor_number) VALUES ($1, $2) " +
            "RETURNING id, building_id, floor_number",
            [req.body.buildingId, req.body.floorNumber]
        );
        const row = result.rows[0];
        res.status(201).json({
            floor: { id: row.id, buildingId: row.building_id, floorNumber: row.floor_number },
        });
    } catch (error) {
        if (error.code === UNIQUE_VIOLATION) {
            return res.status(409).json({ message: "This building already has this floor." });
        }
        if (error.code === FOREIGN_KEY_VIOLATION) {
            return res.status(400).json({ message: "Building not found." });
        }
        throw error;
    }
});

router.delete("/floors/:id", async (req, res) => {
    const id = readId(req);
    try {
        const result = await pool.query("DELETE FROM floors WHERE id = $1", [id]);
        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Floor not found." });
        }
        res.status(204).end();
    } catch (error) {
        if (error.code === FOREIGN_KEY_VIOLATION) {
            return res.status(409).json({
                message: "This floor has rooms with meetings. Move or delete those meetings first.",
            });
        }
        throw error;
    }
});

// ---------- Rooms ----------

const roomRules = [
    body("floorId").isInt({ min: 1 }).withMessage("Choose a floor.").toInt(),
    body("name").trim().notEmpty().withMessage("Room name is required.")
        .isLength({ max: 50 }).withMessage("Room name is too long."),
    body("capacity").isInt({ min: 1, max: 1000 }).withMessage("Capacity must be at least 1.").toInt(),
    body("hasProjector").optional().isBoolean().withMessage("Must be true or false.").toBoolean(),
    body("hasScreen").optional().isBoolean().withMessage("Must be true or false.").toBoolean(),
    body("hasWhiteboard").optional().isBoolean().withMessage("Must be true or false.").toBoolean(),
];

function roomValues(body) {
    return [
        body.floorId,
        body.name,
        body.capacity,
        Boolean(body.hasProjector),
        Boolean(body.hasScreen),
        Boolean(body.hasWhiteboard),
    ];
}

router.post("/rooms", roomRules, handleValidation, async (req, res) => {
    try {
        const result = await pool.query(
            "INSERT INTO rooms (floor_id, name, capacity, has_projector, has_screen, has_whiteboard) " +
            "VALUES ($1, $2, $3, $4, $5, $6) RETURNING *",
            roomValues(req.body)
        );
        res.status(201).json({ room: toRoom(result.rows[0]) });
    } catch (error) {
        if (error.code === UNIQUE_VIOLATION) {
            return res.status(409).json({ message: "This floor already has a room with this name." });
        }
        if (error.code === FOREIGN_KEY_VIOLATION) {
            return res.status(400).json({ message: "Floor not found." });
        }
        throw error;
    }
});

router.put("/rooms/:id", roomRules, handleValidation, async (req, res) => {
    const id = readId(req);
    try {
        const result = await pool.query(
            "UPDATE rooms SET floor_id = $1, name = $2, capacity = $3, has_projector = $4, " +
            "has_screen = $5, has_whiteboard = $6 WHERE id = $7 RETURNING *",
            [...roomValues(req.body), id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Room not found." });
        }
        res.json({ room: toRoom(result.rows[0]) });
    } catch (error) {
        if (error.code === UNIQUE_VIOLATION) {
            return res.status(409).json({ message: "This floor already has a room with this name." });
        }
        if (error.code === FOREIGN_KEY_VIOLATION) {
            return res.status(400).json({ message: "Floor not found." });
        }
        throw error;
    }
});

router.delete("/rooms/:id", async (req, res) => {
    const id = readId(req);
    try {
        const result = await pool.query("DELETE FROM rooms WHERE id = $1", [id]);
        if (result.rowCount === 0) {
            return res.status(404).json({ message: "Room not found." });
        }
        res.status(204).end();
    } catch (error) {
        // ON DELETE RESTRICT: a room with meetings cannot be deleted
        if (error.code === FOREIGN_KEY_VIOLATION) {
            return res.status(409).json({
                message: "This room has meetings. Move or delete those meetings first.",
            });
        }
        throw error;
    }
});

// ---------- Users ----------

const ROLES = ["admin", "employee"];

function toUser(row) {
    return {
        id: row.id,
        name: row.name,
        email: row.email,
        role: row.role,
        departmentId: row.department_id,
        departmentName: row.department_name,
    };
}

const USER_SELECT =
    "SELECT u.id, u.name, u.email, u.role, u.department_id, d.name AS department_name " +
    "FROM users u LEFT JOIN departments d ON d.id = u.department_id ";

// GET /api/admin/users - every user with role and department (never the password hash)
router.get("/users", async (req, res) => {
    const result = await pool.query(USER_SELECT + "ORDER BY u.name");
    res.json({ users: result.rows.map(toUser) });
});

const userRules = [
    body("role").isIn(ROLES).withMessage("Role must be admin or employee."),
    body("departmentId").isInt({ min: 1 }).withMessage("Choose a department.").toInt(),
];

// PUT /api/admin/users/:id - change a user's role and department
router.put("/users/:id", userRules, handleValidation, async (req, res) => {
    const id = readId(req);
    const { role, departmentId } = req.body;

    // An admin cannot take away their own admin role,
    // so the company can never be left without an admin by mistake
    if (id === req.user.id && role !== "admin") {
        return res.status(400).json({ message: "You cannot remove your own admin role." });
    }

    try {
        const result = await pool.query(
            "UPDATE users SET role = $1, department_id = $2 WHERE id = $3",
            [role, departmentId, id]
        );
        if (result.rowCount === 0) {
            return res.status(404).json({ message: "User not found." });
        }
    } catch (error) {
        if (error.code === FOREIGN_KEY_VIOLATION) {
            return res.status(400).json({ message: "Department not found." });
        }
        throw error;
    }

    const updated = await pool.query(USER_SELECT + "WHERE u.id = $1", [id]);
    res.json({ user: toUser(updated.rows[0]) });
});

export default router;