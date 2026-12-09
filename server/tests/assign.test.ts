import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";
import { loginAsDemoAdmin, loginAsNewEmployee } from "./helpers.js";

const app = createApp();

let riley: Record<string, string>; // an employee
let admin: Record<string, string>; // IT
let demoAdminId: number;
let rileyId: number;

beforeAll(async () => {
  riley = await loginAsNewEmployee(app, "Riley Chen", "riley.chen@example.com");
  admin = await loginAsDemoAdmin();
  const { rows } = await pool.query(
    "select id, email from users where lower(email) in ('admin@techsupport.local', 'riley.chen@example.com')",
  );
  demoAdminId = rows.find((u) => u.email === "admin@techsupport.local").id;
  rileyId = rows.find((u) => u.email === "riley.chen@example.com").id;
});

afterAll(async () => {
  await pool.end();
});

// riley reports a ticket, returns its id
async function rileysTicket() {
  const res = await request(app).post("/api/tickets").set(riley).send({
    title: "Can't print",
    description: "The 3rd floor printer says it's offline.",
    category: "hardware",
  });
  return res.body.id as number;
}

describe("GET /api/users/technicians", () => {
  it("lists the IT team for admins", async () => {
    const res = await request(app).get("/api/users/technicians").set(admin);

    expect(res.status).toBe(200);
    expect(res.body).toContainEqual({ id: demoAdminId, name: "Demo Admin" });
    expect(res.body.map((u: { id: number }) => u.id)).not.toContain(rileyId);
  });

  it("is off limits to employees and guests", async () => {
    const employee = await request(app).get("/api/users/technicians").set(riley);
    const guest = await request(app).get("/api/users/technicians");

    expect(employee.status).toBe(403);
    expect(guest.status).toBe(401);
  });
});

describe("PATCH /api/tickets/:id/assignee", () => {
  it("assigns a ticket to someone on the IT team", async () => {
    const id = await rileysTicket();

    const res = await request(app)
      .patch(`/api/tickets/${id}/assignee`)
      .set(admin)
      .send({ assigneeId: demoAdminId });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, assigneeId: demoAdminId, assigneeName: "Demo Admin" });
  });

  it("unassigns a ticket with null", async () => {
    const id = await rileysTicket();
    await request(app).patch(`/api/tickets/${id}/assignee`).set(admin).send({ assigneeId: demoAdminId });

    const res = await request(app)
      .patch(`/api/tickets/${id}/assignee`)
      .set(admin)
      .send({ assigneeId: null });

    expect(res.body).toMatchObject({ assigneeId: null, assigneeName: null });
  });

  it("lets the employee see who's working on their ticket", async () => {
    const id = await rileysTicket();
    await request(app).patch(`/api/tickets/${id}/assignee`).set(admin).send({ assigneeId: demoAdminId });

    const res = await request(app).get(`/api/tickets/${id}`).set(riley);

    expect(res.body.assigneeName).toBe("Demo Admin");
  });

  it("won't assign a ticket to an employee", async () => {
    const id = await rileysTicket();

    const res = await request(app)
      .patch(`/api/tickets/${id}/assignee`)
      .set(admin)
      .send({ assigneeId: rileyId });

    expect(res.status).toBe(400);
    expect(res.body.fields.assigneeId).toBeDefined();
  });

  it("rejects an assignee that isn't a number", async () => {
    const id = await rileysTicket();

    const res = await request(app)
      .patch(`/api/tickets/${id}/assignee`)
      .set(admin)
      .send({ assigneeId: "Demo Admin" });

    expect(res.status).toBe(400);
    expect(res.body.fields.assigneeId).toBeDefined();
  });

  it("returns 404 for a ticket that doesn't exist", async () => {
    const res = await request(app)
      .patch("/api/tickets/999999/assignee")
      .set(admin)
      .send({ assigneeId: demoAdminId });

    expect(res.status).toBe(404);
  });

  it("doesn't let employees assign tickets", async () => {
    const id = await rileysTicket();

    const res = await request(app)
      .patch(`/api/tickets/${id}/assignee`)
      .set(riley)
      .send({ assigneeId: demoAdminId });
    const { rows } = await pool.query("select assignee_id from tickets where id = $1", [id]);

    expect(res.status).toBe(403);
    expect(rows[0].assignee_id).toBeNull();
  });
});
