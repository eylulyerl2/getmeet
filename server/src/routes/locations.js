import express from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// GET /api/locations - all buildings with their floors and rooms (any logged-in user)
router.get("/", requireAuth, async (req, res) => {
    // LEFT JOIN keeps buildings without floors and floors without rooms
    const result = await pool.query(
        "SELECT b.id AS building_id, b.name AS building_name, b.address, " +
        "f.id AS floor_id, f.floor_number, " +
        "r.id AS room_id, r.name AS room_name, r.capacity, " +
        "r.has_projector, r.has_screen, r.has_whiteboard " +
        "FROM buildings b " +
        "LEFT JOIN floors f ON f.building_id = b.id " +
        "LEFT JOIN rooms r ON r.floor_id = f.id " +
        "ORDER BY b.name, f.floor_number, r.name"
    );

    // The query returns one flat row per room. Here we turn it into a tree:
    // building -> floors -> rooms
    const buildings = [];
    const buildingById = new Map();
    const floorById = new Map();

    for (const row of result.rows) {
        let building = buildingById.get(row.building_id);
        if (!building) {
            building = { id: row.building_id, name: row.building_name, address: row.address, floors: [] };
            buildingById.set(row.building_id, building);
            buildings.push(building);
        }

        if (row.floor_id === null) continue;
        let floor = floorById.get(row.floor_id);
        if (!floor) {
            floor = { id: row.floor_id, floorNumber: row.floor_number, rooms: [] };
            floorById.set(row.floor_id, floor);
            building.floors.push(floor);
        }

        if (row.room_id === null) continue;
        floor.rooms.push({
            id: row.room_id,
            name: row.room_name,
            capacity: row.capacity,
            hasProjector: row.has_projector,
            hasScreen: row.has_screen,
            hasWhiteboard: row.has_whiteboard,
        });
    }

    res.json({ buildings });
});

export default router;