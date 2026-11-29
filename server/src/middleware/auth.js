import jwt from "jsonwebtoken";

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
export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ message: "You do not have permission to do this." });
    }
    next();
  };
}