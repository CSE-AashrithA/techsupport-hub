import { Router } from "express";
import { hashPassword, verifyPassword } from "../auth/passwords.js";
import { createToken } from "../auth/tokens.js";
import { pool } from "../db.js";
import { validateLogin, validateSignup } from "../validation.js";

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

// used when the email doesn't exist, so a wrong email takes as long as a wrong password.
// otherwise response times would reveal which emails have accounts.
const dummyHash = hashPassword("not-a-real-password");

// POST /api/auth/login  { email, password }  ->  { token, user }
authRouter.post("/login", async (req, res) => {
  const result = validateLogin(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }

  const { email, password } = result.value;
  const { rows } = await pool.query<{
    id: number;
    name: string;
    email: string;
    role: "employee" | "admin";
    password_hash: string | null;
  }>("select id, name, email, role, password_hash from users where lower(email) = $1", [email]);
  const user = rows[0];

  const passwordMatches = await verifyPassword(password, user?.password_hash ?? (await dummyHash));
  if (!user || !user.password_hash || !passwordMatches) {
    // same message either way, so nobody can use this to find out who has an account
    res.status(401).json({ error: "Email or password is incorrect" });
    return;
  }

  const token = await createToken({ id: user.id, name: user.name, role: user.role });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});
