import express from "express";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { body, validationResult } from "express-validator";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

const SALT_ROUNDS = 10;

// At most 10 failed login attempts per IP address in 15 minutes (brute-force protection).
// Successful logins are not counted, so switching between accounts never locks anyone out.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many login attempts. Please try again in 15 minutes." },
});

// Creates a signed token that contains only the user's id and role
function createToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "8h",
  });
}

// The user data we send to the browser (never the password hash)
function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    departmentId: row.department_id,
    departmentName: row.department_name || null,
  };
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

const registerRules = [
  body("name").trim().notEmpty().withMessage("Full name is required.")
    .isLength({ max: 100 }).withMessage("Full name is too long."),
  body("email").trim().isEmail().withMessage("Enter a valid email address.")
    .customSanitizer((value) => value.toLowerCase()),
  body("password").isString().isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters."),
  body("departmentId").isInt({ min: 1 }).withMessage("Choose your department.").toInt(),
];

const loginRules = [
  body("email").trim().isEmail().withMessage("Enter a valid email address.")
    .customSanitizer((value) => value.toLowerCase()),
  body("password").isString().notEmpty().withMessage("Password is required."),
];

// POST /api/auth/register
router.post("/register", registerRules, handleValidation, async (req, res) => {
  const { name, email, password, departmentId } = req.body;

  // Only the company's email domain may register (proposal, section 3.10)
  const allowedDomain = (process.env.ALLOWED_EMAIL_DOMAIN || "").toLowerCase();
  if (!email.endsWith("@" + allowedDomain)) {
    return res.status(400).json({
      message: "Please use your company email address (@" + allowedDomain + ").",
    });
  }

  try {
    const existing = await pool.query("SELECT id FROM users WHERE email = $1", [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const department = await pool.query("SELECT name FROM departments WHERE id = $1", [departmentId]);
    if (department.rows.length === 0) {
      return res.status(400).json({ message: "Department not found." });
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    const result = await pool.query(
      "INSERT INTO users (name, email, password_hash, department_id) VALUES ($1, $2, $3, $4) " +
        "RETURNING id, name, email, role, department_id",
      [name, email, passwordHash, departmentId]
    );

    const user = { ...result.rows[0], department_name: department.rows[0].name };
    res.status(201).json({ token: createToken(user), user: toPublicUser(user) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

// POST /api/auth/login
router.post("/login", loginLimiter, loginRules, handleValidation, async (req, res) => {
  const { email, password } = req.body;

  try {
    const result = await pool.query(
      "SELECT u.id, u.name, u.email, u.role, u.password_hash, u.department_id, " +
        "d.name AS department_name " +
        "FROM users u LEFT JOIN departments d ON d.id = u.department_id " +
        "WHERE u.email = $1",
      [email]
    );
    const user = result.rows[0];

    // Same message for a wrong email and a wrong password,
    // so nobody can find out which emails have an account
    const passwordIsCorrect = user ? await bcrypt.compare(password, user.password_hash) : false;
    if (!passwordIsCorrect) {
      return res.status(401).json({ message: "Email or password is incorrect." });
    }

    res.json({ token: createToken(user), user: toPublicUser(user) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

// GET /api/auth/me  (needs a valid token)
router.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT u.id, u.name, u.email, u.role, u.department_id, d.name AS department_name " +
        "FROM users u LEFT JOIN departments d ON d.id = u.department_id " +
        "WHERE u.id = $1",
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "User not found." });
    }

    res.json({ user: toPublicUser(result.rows[0]) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  }
});

// Loads one user with the department name (for the answers below)
async function findUser(id) {
  const result = await pool.query(
    "SELECT u.id, u.name, u.email, u.role, u.department_id, d.name AS department_name " +
      "FROM users u LEFT JOIN departments d ON d.id = u.department_id WHERE u.id = $1",
    [id]
  );
  return result.rows[0] || null;
}

const profileRules = [
  body("name").trim().notEmpty().withMessage("Full name is required.")
    .isLength({ max: 100 }).withMessage("Full name is too long."),
  body("departmentId").isInt({ min: 1 }).withMessage("Choose your department.").toInt(),
];

// PUT /api/auth/me - change my name and department (Profile page)
// The email and the role cannot be changed here.
router.put("/me", requireAuth, profileRules, handleValidation, async (req, res) => {
  const { name, departmentId } = req.body;

  const department = await pool.query("SELECT id FROM departments WHERE id = $1", [departmentId]);
  if (department.rows.length === 0) {
    return res.status(400).json({ message: "Department not found." });
  }

  await pool.query("UPDATE users SET name = $1, department_id = $2 WHERE id = $3", [
    name,
    departmentId,
    req.user.id,
  ]);
  res.json({ user: toPublicUser(await findUser(req.user.id)) });
});

const passwordRules = [
  body("currentPassword").isString().notEmpty().withMessage("Enter your current password."),
  body("newPassword").isString().isLength({ min: 8 })
    .withMessage("The new password must be at least 8 characters.").bail()
    .custom((value, { req }) => value !== req.body.currentPassword)
    .withMessage("The new password must be different from the current one."),
];

// PUT /api/auth/password - change my password (the current password is needed)
router.put("/password", requireAuth, passwordRules, handleValidation, async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const result = await pool.query("SELECT password_hash FROM users WHERE id = $1", [req.user.id]);
  const user = result.rows[0];

  // Someone who finds an open laptop cannot change the password without knowing it
  const passwordIsCorrect = user ? await bcrypt.compare(currentPassword, user.password_hash) : false;
  if (!passwordIsCorrect) {
    return res.status(400).json({
      message: "Your current password is not correct.",
      errors: [{ field: "currentPassword", message: "Your current password is not correct." }],
    });
  }

  const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [passwordHash, req.user.id]);
  res.json({ message: "Your password has been changed." });
});

export default router;