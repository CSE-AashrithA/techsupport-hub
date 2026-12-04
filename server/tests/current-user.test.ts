import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";

const app = createApp();
let token = "";

const ticket = {
  title: "Monitor flickers",
  description: "The second screen flickers every few seconds.",
  category: "hardware",
};

// make a real account and log in once, so tests can act as that person
beforeAll(async () => {
  const account = { name: "Jordan Lee", email: "jordan.lee@example.com", password: "jordans passphrase" };
  await request(app).post("/api/auth/signup").send(account);
  const res = await request(app)
    .post("/api/auth/login")
    .send({ email: account.email, password: account.password });
  token = res.body.token;
});

afterAll(async () => {
  await pool.end();
});

describe("knowing who's asking", () => {
  it("saves a ticket under the logged-in person's name", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set("Authorization", `Bearer ${token}`)
      .send(ticket);

    expect(res.status).toBe(201);
    expect(res.body.requesterName).toBe("Jordan Lee");
  });

  it("posts updates under the logged-in person's name", async () => {
    const created = await request(app)
      .post("/api/tickets")
      .set("Authorization", `Bearer ${token}`)
      .send(ticket);

    const res = await request(app)
      .post(`/api/tickets/${created.body.id}/comments`)
      .set("Authorization", `Bearer ${token}`)
      .send({ body: "Swapped the cable, still flickering." });

    expect(res.body.authorName).toBe("Jordan Lee");
  });

  it("still works without logging in for now (falls back to the demo employee)", async () => {
    const res = await request(app).post("/api/tickets").send(ticket);

    expect(res.body.requesterName).toBe("Demo Employee");
  });

  it("turns away a fake or expired token instead of guessing", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set("Authorization", "Bearer not-a-real-token")
      .send(ticket);

    expect(res.status).toBe(401);
  });
});
