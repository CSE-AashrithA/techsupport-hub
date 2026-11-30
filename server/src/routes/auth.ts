import { Router } from "express";
import { hashPassword } from "../auth/passwords.js";
import { pool } from "../db.js";
import { validateSignup } from "../validation.js";

export const authRouter = Router();

// POST /api/auth/signup  { name, email, password }
// everyone who signs up is an employee. admins are promoted later, never self-chosen.
authRouter.post("/signup", async (req, res) => {
  const result = validateSignup(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }

  const { name, email, password } = result.value;
  const passwordHash = await hashPassword(password);

  try {
    const { rows } = await pool.query(
      `insert into users (name, email, password_hash, role)
       values ($1, $2, $3, 'employee')
       returning id, name, email, role, created_at as "createdAt"`,
      [name, email, passwordHash],
    );
    // the hash never leaves the server
    res.status(201).json(rows[0]);
  } catch (err) {
    // 23505 = unique violation: that email (in any capitalization) already has an account
    if ((err as { code?: string }).code === "23505") {
      res.status(409).json({
        error: "An account with this email already exists",
        fields: { email: "This email already has an account. Try logging in." },
      });
      return;
    }
    throw err;
  }
});
