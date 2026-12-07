import type { Express } from "express";
import request from "supertest";
import { pool } from "../src/db.js";
import { createToken } from "../src/auth/tokens.js";

// signs up a new employee and logs in. returns the "Authorization" header to send.
export async function loginAsNewEmployee(app: Express, name: string, email: string) {
  const password = "a long enough password";
  await request(app).post("/api/auth/signup").send({ name, email, password });
  const res = await request(app).post("/api/auth/login").send({ email, password });
  if (!res.body.token) throw new Error(`couldn't log in as ${email}: ${JSON.stringify(res.body)}`);
  return { Authorization: `Bearer ${res.body.token}` };
}

// the demo admin has no password (there's no admin sign up yet), so tests make its token directly
export async function loginAsDemoAdmin() {
  const { rows } = await pool.query<{ id: number; name: string }>(
    "select id, name from users where lower(email) = 'admin@techsupport.local'",
  );
  const token = await createToken({ id: rows[0].id, name: rows[0].name, role: "admin" });
  return { Authorization: `Bearer ${token}` };
}
