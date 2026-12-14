import express from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

const DAYS_AHEAD = 7;

// GET /api/dashboard - everything the dashboard needs in one request:
//   meetings:     my meetings that have not ended yet (next 7 days) with readiness indicators
//   invitations:  invitations waiting for my answer
//   actionItems:  my open action items
// The frontend splits the meetings into "today" and "later" in the user's own time zone.
// The readiness indicators are calculated from existing data, no extra table is needed (proposal 3.2).
router.get("/", requireAuth, async (req, res) => {
    const userId = req.user.id;

    // My meetings: I organise them, or I am invited and did not decline
    const meetings = await pool.query(
        "SELECT m.id, m.title, m.start_time, m.end_time, m.type, m.platform, " +
        "(m.meeting_link IS NOT NULL) AS link_added, " +
        "(m.briefing IS NOT NULL AND m.briefing <> '') AS has_briefing, " +
        "(m.organizer_id = $1) AS is_organizer, org.name AS organizer_name, " +
        "me.response AS my_response, " +
        "r.name AS room_name, f.floor_number, b.name AS building_name, " +
        // Attendance: how many invited people accepted (the organizer counts as accepted)
        "(SELECT COUNT(*) FROM meeting_participants p WHERE p.meeting_id = m.id)::int AS invited_count, " +
        "(SELECT COUNT(*) FROM meeting_participants p " +
        " WHERE p.meeting_id = m.id AND p.response = 'accepted')::int AS accepted_count, " +
        // Materials: how many agenda items already have their material link
        "(SELECT COUNT(*) FROM agenda_items a WHERE a.meeting_id = m.id)::int AS agenda_count, " +
        "(SELECT COUNT(*) FROM agenda_items a " +
        " WHERE a.meeting_id = m.id AND a.material_url IS NOT NULL)::int AS material_count " +
        "FROM meetings m " +
        "JOIN users org ON org.id = m.organizer_id " +
        "LEFT JOIN meeting_participants me ON me.meeting_id = m.id AND me.user_id = $1 " +
        "LEFT JOIN rooms r ON r.id = m.room_id " +
        "LEFT JOIN floors f ON f.id = r.floor_id " +
        "LEFT JOIN buildings b ON b.id = f.building_id " +
        "WHERE m.status = 'scheduled' " +
        "AND (m.organizer_id = $1 OR (me.user_id IS NOT NULL AND me.response <> 'declined')) " +
        "AND m.end_time > NOW() AND m.start_time < NOW() + ($2 || ' days')::interval " +
        "ORDER BY m.start_time",
        [userId, String(DAYS_AHEAD)]
    );

    // "You are presenting": my agenda items in these meetings
    const meetingIds = meetings.rows.map((row) => row.id);
    const presenting = await pool.query(
        "SELECT meeting_id, title, duration_min FROM agenda_items " +
        "WHERE presenter_id = $1 AND meeting_id = ANY($2::int[]) ORDER BY order_no",
        [userId, meetingIds]
    );

    // Invitations waiting for my answer (only meetings that have not started)
    const invitations = await pool.query(
        "SELECT m.id, m.title, m.start_time, m.end_time, m.type, m.platform, " +
        "u.name AS organizer_name, r.name AS room_name " +
        "FROM meeting_participants p " +
        "JOIN meetings m ON m.id = p.meeting_id " +
        "JOIN users u ON u.id = m.organizer_id " +
        "LEFT JOIN rooms r ON r.id = m.room_id " +
        "WHERE p.user_id = $1 AND p.response = 'pending' AND m.status = 'scheduled' " +
        "AND m.start_time > NOW() " +
        "ORDER BY m.start_time",
        [userId]
    );

    // My open action items (not done yet)
    const actionItems = await pool.query(
        "SELECT a.id, a.description, a.status, to_char(a.due_date, 'YYYY-MM-DD') AS due_date, " +
        "m.id AS meeting_id, m.title AS meeting_title " +
        "FROM action_items a JOIN meetings m ON m.id = a.meeting_id " +
        "WHERE a.assignee_id = $1 AND a.status <> 'done' " +
        "ORDER BY a.due_date NULLS LAST, a.created_at",
        [userId]
    );

    res.json({
        meetings: meetings.rows.map((row) => ({
            id: row.id,
            title: row.title,
            startTime: row.start_time,
            endTime: row.end_time,
            type: row.type,
            platform: row.platform,
            room: row.room_name
                ? { name: row.room_name, floorNumber: row.floor_number, buildingName: row.building_name }
                : null,
            organizerName: row.organizer_name,
            isOrganizer: row.is_organizer,
            myResponse: row.is_organizer ? "accepted" : row.my_response,
            readiness: {
                linkAdded: row.link_added,
                hasBriefing: row.has_briefing,
                acceptedCount: row.accepted_count,
                invitedCount: row.invited_count,
                materialCount: row.material_count,
                agendaCount: row.agenda_count,
                myPresentations: presenting.rows
                    .filter((item) => item.meeting_id === row.id)
                    .map((item) => ({ title: item.title, durationMin: item.duration_min })),
            },
        })),
        invitations: invitations.rows.map((row) => ({
            id: row.id,
            title: row.title,
            startTime: row.start_time,
            endTime: row.end_time,
            type: row.type,
            platform: row.platform,
            roomName: row.room_name,
            organizerName: row.organizer_name,
        })),
        actionItems: actionItems.rows.map((row) => ({
            id: row.id,
            description: row.description,
            status: row.status,
            dueDate: row.due_date,
            meeting: { id: row.meeting_id, title: row.meeting_title },
        })),
    });
});

export default router;