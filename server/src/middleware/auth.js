import jwt from "jsonwebtoken";
import { pool } from "../db.js";

// Checks the JWT sent in the header: "Authorization: Bearer <token>".
// If it is valid, the user's id and role are added to req.user.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const [type, token] = header.split(" ");

  if (type !== "Bearer" || !token) {
    return res.status(401).json({ message: "Please log in." });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.id, role: payload.role };
    next();
  } catch {
    return res.status(401).json({ message: "Your session has expired. Please log in again." });
  }
}

// Allows the request only if the logged-in user has the given role.
// Use it after requireAuth, e.g. router.get("/", requireAuth, requireRole("admin"), ...)
// The role is read from the database, not from the token: when an admin changes
// someone's role, it counts at once, not only after the old token expires (8 hours).
export function requireRole(role) {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Please log in." });
    }
    const result = await pool.query("SELECT role FROM users WHERE id = $1", [req.user.id]);
    const currentRole = result.rows.length > 0 ? result.rows[0].role : null;
    if (currentRole !== role) {
      return res.status(403).json({ message: "You do not have permission to do this." });
    }
    req.user.role = currentRole;
    next();
  };
}