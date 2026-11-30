import request from "supertest";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { verifyPassword } from "../src/auth/passwords.js";
import { pool } from "../src/db.js";

const app = createApp();

afterAll(async () => {
  await pool.end();
});

// each test uses its own email so they don't trip over each other
let counter = 0;
function newAccount(overrides: Record<string, string> = {}) {
  counter += 1;
  return {
    name: "Priya Shah",
    email: `priya${counter}@example.com`,
    password: "a long passphrase",
    ...overrides,
  };
}

describe("POST /api/auth/signup", () => {
  it("creates an employee account", async () => {
    const account = newAccount();

    const res = await request(app).post("/api/auth/signup").send(account);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: "Priya Shah", email: account.email, role: "employee" });
    expect(typeof res.body.id).toBe("number");
  });

  it("never sends the password or its hash back", async () => {
    const res = await request(app).post("/api/auth/signup").send(newAccount());

    expect(JSON.stringify(res.body)).not.toContain("a long passphrase");
    expect(res.body).not.toHaveProperty("passwordHash");
    expect(res.body).not.toHaveProperty("password_hash");
  });

  it("stores a hash that matches the password, not the password itself", async () => {
    const account = newAccount();
    await request(app).post("/api/auth/signup").send(account);

    const { rows } = await pool.query("select password_hash from users where email = $1", [
      account.email,
    ]);
    expect(rows[0].password_hash).not.toBe(account.password);
    expect(await verifyPassword(account.password, rows[0].password_hash)).toBe(true);
  });

  it("can't be used to make yourself an admin", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ ...newAccount(), role: "admin" });

    expect(res.body.role).toBe("employee");
  });

  it("saves emails in lowercase", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send(newAccount({ email: "  Mixed.Case@Example.COM " }));

    expect(res.body.email).toBe("mixed.case@example.com");
  });

  it("rejects an email that already has an account, in any capitalization", async () => {
    const account = newAccount();
    await request(app).post("/api/auth/signup").send(account);

    const res = await request(app)
      .post("/api/auth/signup")
      .send({ ...account, email: account.email.toUpperCase() });

    expect(res.status).toBe(409);
    expect(res.body.fields.email).toBeDefined();
  });

  it("rejects a short password, a bad email and a missing name", async () => {
    const res = await request(app)
      .post("/api/auth/signup")
      .send({ name: " ", email: "not-an-email", password: "short" });

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.fields).sort()).toEqual(["email", "name", "password"]);
  });
});
