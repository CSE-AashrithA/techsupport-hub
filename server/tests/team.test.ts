import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";
import { loginAsDemoAdmin, loginAsNewEmployee } from "./helpers.js";

const app = createApp();

let admin: Record<string, string>; // the demo admin
let demoAdminId: number;

async function idOf(email: string) {
  const { rows } = await pool.query("select id from users where lower(email) = $1", [email]);
  return rows[0].id as number;
}

beforeAll(async () => {
  admin = await loginAsDemoAdmin();
  demoAdminId = await idOf("admin@techsupport.local");
});

afterAll(async () => {
  await pool.end();
});

describe("GET /api/users", () => {
  it("lists every account with ticket counts, IT first", async () => {
    await loginAsNewEmployee(app, "Avery Brooks", "avery.brooks@example.com");

    const res = await request(app).get("/api/users").set(admin);

    expect(res.status).toBe(200);
    expect(res.body[0].role).toBe("admin");
    expect(res.body).toContainEqual(
      expect.objectContaining({ name: "Avery Brooks", role: "employee", reported: 0, active: 0 }),
    );
  });

  it("never sends password hashes", async () => {
    const res = await request(app).get("/api/users").set(admin);

    expect(JSON.stringify(res.body)).not.toMatch(/password|scrypt/i);
  });

  it("is off limits to employees and guests", async () => {
    const employee = await loginAsNewEmployee(app, "Quinn Hayes", "quinn.hayes@example.com");

    expect((await request(app).get("/api/users").set(employee)).status).toBe(403);
    expect((await request(app).get("/api/users")).status).toBe(401);
  });
});

describe("PATCH /api/users/:id/role", () => {
  it("makes an employee an IT admin, and their powers work right away", async () => {
    const jamie = await loginAsNewEmployee(app, "Jamie Fox", "jamie.fox@example.com");
    const jamieId = await idOf("jamie.fox@example.com");

    const res = await request(app).patch(`/api/users/${jamieId}/role`).set(admin).send({ role: "admin" });
    // the same login token as before, no need to log in again
    const stats = await request(app).get("/api/stats").set(jamie);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: jamieId, role: "admin" });
    expect(stats.status).toBe(200);
  });

  it("takes admin powers away right away too", async () => {
    const rowan = await loginAsNewEmployee(app, "Rowan Lee", "rowan.lee@example.com");
    const rowanId = await idOf("rowan.lee@example.com");
    await request(app).patch(`/api/users/${rowanId}/role`).set(admin).send({ role: "admin" });

    await request(app).patch(`/api/users/${rowanId}/role`).set(admin).send({ role: "employee" });
    const stats = await request(app).get("/api/stats").set(rowan);

    expect(stats.status).toBe(403);
  });

  it("hands an ex-admin's unfinished tickets back to the queue", async () => {
    await loginAsNewEmployee(app, "Sky Patel", "sky.patel@example.com");
    const skyId = await idOf("sky.patel@example.com");
    await request(app).patch(`/api/users/${skyId}/role`).set(admin).send({ role: "admin" });
    const reporter = await loginAsNewEmployee(app, "Drew Kim", "drew.kim@example.com");
    const ticket = await request(app).post("/api/tickets").set(reporter).send({
      title: "Badge reader broken",
      description: "The door badge reader on floor 2 doesn't beep.",
      category: "hardware",
    });
    await request(app).patch(`/api/tickets/${ticket.body.id}/assignee`).set(admin).send({ assigneeId: skyId });

    const res = await request(app).patch(`/api/users/${skyId}/role`).set(admin).send({ role: "employee" });
    const { rows } = await pool.query("select assignee_id from tickets where id = $1", [ticket.body.id]);

    expect(res.body.releasedTickets).toBe(1);
    expect(rows[0].assignee_id).toBeNull();
  });

  it("won't let you change your own role", async () => {
    const res = await request(app).patch(`/api/users/${demoAdminId}/role`).set(admin).send({ role: "employee" });
    const { rows } = await pool.query("select role from users where id = $1", [demoAdminId]);

    expect(res.status).toBe(400);
    expect(rows[0].role).toBe("admin");
  });

  it("rejects a role that doesn't exist", async () => {
    const id = await idOf("avery.brooks@example.com");

    const res = await request(app).patch(`/api/users/${id}/role`).set(admin).send({ role: "superuser" });

    expect(res.status).toBe(400);
    expect(res.body.fields.role).toBeDefined();
  });

  it("returns 404 for a user that doesn't exist", async () => {
    const res = await request(app).patch("/api/users/999999/role").set(admin).send({ role: "admin" });

    expect(res.status).toBe(404);
  });

  it("doesn't let employees change roles", async () => {
    const employee = await loginAsNewEmployee(app, "Casey Moss", "casey.moss@example.com");
    const caseyId = await idOf("casey.moss@example.com");

    const res = await request(app).patch(`/api/users/${caseyId}/role`).set(employee).send({ role: "admin" });
    const { rows } = await pool.query("select role from users where id = $1", [caseyId]);

    expect(res.status).toBe(403);
    expect(rows[0].role).toBe("employee");
  });
});
