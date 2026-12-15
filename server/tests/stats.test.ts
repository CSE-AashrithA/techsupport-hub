import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";
import { loginAsDemoAdmin, loginAsNewEmployee } from "./helpers.js";

const app = createApp();

let morgan: Record<string, string>; // an employee
let admin: Record<string, string>; // IT
let demoAdminId: number;

// other test files leave tickets behind, so these tests compare numbers
// before and after a change instead of expecting exact totals
async function stats() {
  const res = await request(app).get("/api/stats").set(admin);
  return res.body;
}

async function morgansTicket(changes: Record<string, string> = {}) {
  const res = await request(app)
    .post("/api/tickets")
    .set(morgan)
    .send({
      title: "Laptop fan is really loud",
      description: "It sounds like a jet engine during video calls.",
      category: "hardware",
      priority: "medium",
      ...changes,
    });
  return res.body.id as number;
}

const workloadOf = (body: { workload: { id: number; active: number }[] }, id: number) =>
  body.workload.find((person) => person.id === id)?.active;

beforeAll(async () => {
  morgan = await loginAsNewEmployee(app, "Morgan Diaz", "morgan.diaz@example.com");
  admin = await loginAsDemoAdmin();
  const { rows } = await pool.query("select id from users where lower(email) = 'admin@techsupport.local'");
  demoAdminId = rows[0].id;
});

afterAll(async () => {
  await pool.end();
});

describe("GET /api/stats", () => {
  it("is only for IT admins", async () => {
    const guest = await request(app).get("/api/stats");
    const employee = await request(app).get("/api/stats").set(morgan);

    expect(guest.status).toBe(401);
    expect(employee.status).toBe(403);
  });

  it("sends every number the dashboard needs", async () => {
    const res = await request(app).get("/api/stats").set(admin);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      open: expect.any(Number),
      inProgress: expect.any(Number),
      urgent: expect.any(Number),
      unassigned: expect.any(Number),
    });
    expect(Array.isArray(res.body.byCategory)).toBe(true);
    expect(res.body.workload).toContainEqual(expect.objectContaining({ id: demoAdminId, name: "Demo Admin" }));
  });

  it("has one entry for each of the last 7 days, oldest first", async () => {
    const { resolvedPerDay } = await stats();
    const days = resolvedPerDay.map((d: { day: string }) => d.day);

    expect(resolvedPerDay).toHaveLength(7);
    expect([...days].sort()).toEqual(days);
    expect(resolvedPerDay.every((d: { count: number }) => Number.isInteger(d.count))).toBe(true);
  });

  it("counts a new urgent ticket as open, urgent and unassigned", async () => {
    const before = await stats();

    await morgansTicket({ priority: "urgent", category: "network" });
    const after = await stats();

    expect(after.open).toBe(before.open + 1);
    expect(after.urgent).toBe(before.urgent + 1);
    expect(after.unassigned).toBe(before.unassigned + 1);
  });

  it("counts unfinished tickets by category", async () => {
    const countOf = (body: { byCategory: { category: string; count: number }[] }) =>
      body.byCategory.find((c) => c.category === "software")?.count ?? 0;
    const before = countOf(await stats());

    await morgansTicket({ category: "software" });

    expect(countOf(await stats())).toBe(before + 1);
  });

  it("adds a resolved ticket to today's count and the average fix time", async () => {
    const id = await morgansTicket();
    const before = await stats();

    await request(app).patch(`/api/tickets/${id}`).set(admin).send({ status: "resolved" });
    const after = await stats();

    expect(after.resolvedPerDay[6].count).toBe(before.resolvedPerDay[6].count + 1);
    expect(after.avgFixHours).toEqual(expect.any(Number));
    expect(after.open).toBe(before.open - 1);
  });

  it("shows how many unfinished tickets each technician has", async () => {
    const id = await morgansTicket();
    const before = workloadOf(await stats(), demoAdminId)!;

    await request(app).patch(`/api/tickets/${id}/assignee`).set(admin).send({ assigneeId: demoAdminId });
    const assigned = workloadOf(await stats(), demoAdminId);

    await request(app).patch(`/api/tickets/${id}`).set(admin).send({ status: "resolved" });
    const finished = workloadOf(await stats(), demoAdminId);

    expect(assigned).toBe(before + 1);
    expect(finished).toBe(before);
  });
});
