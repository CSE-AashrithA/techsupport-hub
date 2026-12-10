import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";
import { loginAsDemoAdmin, loginAsNewEmployee } from "./helpers.js";

const app = createApp();

// "Authorization" headers for the three people in these tests
let sam: Record<string, string>; // an employee
let casey: Record<string, string>; // another employee
let admin: Record<string, string>; // IT

beforeAll(async () => {
  sam = await loginAsNewEmployee(app, "Sam Rivera", "sam.rivera@example.com");
  casey = await loginAsNewEmployee(app, "Casey Park", "casey.park@example.com");
  admin = await loginAsDemoAdmin();
});

afterAll(async () => {
  await pool.end();
});

const goodTicket = {
  title: "Wi-Fi keeps dropping",
  description: "Since this morning, everyone in Lab B loses connection every few minutes.",
  category: "network",
  priority: "high",
};

// sam reports a ticket, returns its id
async function samsTicket(changes: Partial<typeof goodTicket> = {}) {
  const res = await request(app)
    .post("/api/tickets")
    .set(sam)
    .send({ ...goodTicket, ...changes });
  return res.body.id as number;
}

describe("POST /api/tickets", () => {
  it("creates a ticket under the logged-in person and sends it back", async () => {
    const res = await request(app).post("/api/tickets").set(sam).send(goodTicket);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: goodTicket.title,
      category: "network",
      priority: "high",
      status: "open",
      requesterName: "Sam Rivera",
      assigneeName: null,
      resolvedAt: null,
    });
    expect(typeof res.body.id).toBe("number");
  });

  it("actually saves the ticket in the database", async () => {
    const id = await samsTicket();

    const { rows } = await pool.query("select title, status from tickets where id = $1", [id]);
    expect(rows[0]).toEqual({ title: goodTicket.title, status: "open" });
  });

  it("uses medium priority when none is given", async () => {
    const { priority, ...withoutPriority } = goodTicket;
    const res = await request(app).post("/api/tickets").set(sam).send(withoutPriority);

    expect(res.status).toBe(201);
    expect(res.body.priority).toBe("medium");
  });

  it("trims extra spaces around the title", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set(sam)
      .send({ ...goodTicket, title: "   Printer jammed   " });

    expect(res.body.title).toBe("Printer jammed");
  });

  it("rejects a ticket without a title", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set(sam)
      .send({ ...goodTicket, title: "   " });

    expect(res.status).toBe(400);
    expect(res.body.fields.title).toBeDefined();
  });

  it("rejects a category that doesn't exist", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set(sam)
      .send({ ...goodTicket, category: "coffee machine" });

    expect(res.status).toBe(400);
    expect(res.body.fields.category).toBeDefined();
  });

  it("rejects a body that isn't valid JSON", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set(sam)
      .set("Content-Type", "application/json")
      .send("{not json");

    expect(res.status).toBe(400);
  });
});

describe("GET /api/tickets", () => {
  it("lists tickets with the newest first", async () => {
    const older = await samsTicket({ title: "Older ticket" });
    const newer = await samsTicket({ title: "Newer ticket" });

    const res = await request(app).get("/api/tickets").set(sam);
    const ids = res.body.map((t: { id: number }) => t.id);

    expect(res.status).toBe(200);
    expect(ids.indexOf(newer)).toBeLessThan(ids.indexOf(older));
  });

  it("can show only urgent tickets", async () => {
    const urgent = await samsTicket({ priority: "urgent" });

    const res = await request(app).get("/api/tickets?priority=urgent").set(sam);

    expect(res.status).toBe(200);
    expect(res.body.map((t: { id: number }) => t.id)).toContain(urgent);
    expect(res.body.every((t: { priority: string }) => t.priority === "urgent")).toBe(true);
  });

  it("can filter by status", async () => {
    const res = await request(app).get("/api/tickets?status=resolved").set(admin);

    expect(res.status).toBe(200);
    expect(res.body.every((t: { status: string }) => t.status === "resolved")).toBe(true);
  });

  it("rejects a status that doesn't exist", async () => {
    const res = await request(app).get("/api/tickets?status=lost").set(sam);

    expect(res.status).toBe(400);
    expect(res.body.fields.status).toBeDefined();
  });
});

describe("GET /api/tickets/:id", () => {
  it("returns one ticket with its comments", async () => {
    const id = await samsTicket();

    const res = await request(app).get(`/api/tickets/${id}`).set(sam);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id,
      title: goodTicket.title,
      description: goodTicket.description,
      comments: [],
    });
  });

  it("includes comments, oldest first", async () => {
    const id = await samsTicket();
    const { rows } = await pool.query("select id from users where role = 'admin' limit 1");
    await pool.query(
      `insert into ticket_comments (ticket_id, author_id, body)
       values ($1, $2, 'looking into it'), ($1, $2, 'fixed the router')`,
      [id, rows[0].id],
    );

    const res = await request(app).get(`/api/tickets/${id}`).set(sam);

    expect(res.body.comments.map((c: { body: string }) => c.body)).toEqual([
      "looking into it",
      "fixed the router",
    ]);
    expect(res.body.comments[0]).toMatchObject({ authorName: "Demo Admin", authorRole: "admin" });
  });

  it("returns 404 for a ticket that doesn't exist", async () => {
    const res = await request(app).get("/api/tickets/999999").set(sam);

    expect(res.status).toBe(404);
  });

  it("returns 400 when the id isn't a number", async () => {
    const res = await request(app).get("/api/tickets/abc").set(sam);

    expect(res.status).toBe(400);
  });
});

describe("POST /api/tickets/:id/comments", () => {
  it("adds an update and sends it back with the author", async () => {
    const id = await samsTicket();

    const res = await request(app)
      .post(`/api/tickets/${id}/comments`)
      .set(sam)
      .send({ body: "  Restarted the router, still dropping.  " });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      body: "Restarted the router, still dropping.",
      authorName: "Sam Rivera",
      authorRole: "employee",
    });
  });

  it("shows the update when viewing the ticket", async () => {
    const id = await samsTicket();
    await request(app).post(`/api/tickets/${id}/comments`).set(sam).send({ body: "any news?" });

    const res = await request(app).get(`/api/tickets/${id}`).set(sam);

    expect(res.body.comments.map((c: { body: string }) => c.body)).toEqual(["any news?"]);
  });

  it("moves the ticket's last update time forward", async () => {
    const created = await request(app).post("/api/tickets").set(sam).send(goodTicket);
    await new Promise((resolve) => setTimeout(resolve, 20));

    await request(app)
      .post(`/api/tickets/${created.body.id}/comments`)
      .set(sam)
      .send({ body: "update" });
    const res = await request(app).get(`/api/tickets/${created.body.id}`).set(sam);

    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThan(
      new Date(created.body.updatedAt).getTime(),
    );
  });

  it("rejects an empty update", async () => {
    const id = await samsTicket();

    const res = await request(app)
      .post(`/api/tickets/${id}/comments`)
      .set(sam)
      .send({ body: "   " });

    expect(res.status).toBe(400);
    expect(res.body.fields.body).toBeDefined();
  });

  it("returns 404 for a ticket that doesn't exist", async () => {
    const res = await request(app)
      .post("/api/tickets/999999/comments")
      .set(sam)
      .send({ body: "hello?" });

    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/tickets/:id (as IT)", () => {
  it("moves a ticket to in progress", async () => {
    const id = await samsTicket();

    const res = await request(app)
      .patch(`/api/tickets/${id}`)
      .set(admin)
      .send({ status: "in_progress" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, status: "in_progress", resolvedAt: null });
  });

  it("records when a ticket is resolved", async () => {
    const id = await samsTicket();

    const res = await request(app).patch(`/api/tickets/${id}`).set(admin).send({ status: "resolved" });

    expect(res.body.status).toBe("resolved");
    expect(res.body.resolvedAt).not.toBeNull();
  });

  it("keeps the first resolved time when a resolved ticket is closed", async () => {
    const id = await samsTicket();
    const resolved = await request(app)
      .patch(`/api/tickets/${id}`)
      .set(admin)
      .send({ status: "resolved" });

    const closed = await request(app).patch(`/api/tickets/${id}`).set(admin).send({ status: "closed" });

    expect(closed.body.resolvedAt).toBe(resolved.body.resolvedAt);
  });

  it("clears the resolved time when a ticket is reopened", async () => {
    const id = await samsTicket();
    await request(app).patch(`/api/tickets/${id}`).set(admin).send({ status: "resolved" });

    const res = await request(app).patch(`/api/tickets/${id}`).set(admin).send({ status: "open" });

    expect(res.body).toMatchObject({ status: "open", resolvedAt: null });
  });

  it("rejects a status that doesn't exist", async () => {
    const id = await samsTicket();

    const res = await request(app).patch(`/api/tickets/${id}`).set(admin).send({ status: "done-ish" });

    expect(res.status).toBe(400);
    expect(res.body.fields.status).toBeDefined();
  });

  it("returns 404 for a ticket that doesn't exist", async () => {
    const res = await request(app).patch("/api/tickets/999999").set(admin).send({ status: "resolved" });

    expect(res.status).toBe(404);
  });
});

describe("PATCH /api/tickets/:id priority (as IT)", () => {
  it("changes a ticket's priority and leaves its status alone", async () => {
    const id = await samsTicket({ priority: "low" });

    const res = await request(app).patch(`/api/tickets/${id}`).set(admin).send({ priority: "urgent" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id, priority: "urgent", status: "open", resolvedAt: null });
  });

  it("can change status and priority together", async () => {
    const id = await samsTicket();

    const res = await request(app)
      .patch(`/api/tickets/${id}`)
      .set(admin)
      .send({ status: "in_progress", priority: "high" });

    expect(res.body).toMatchObject({ status: "in_progress", priority: "high" });
  });

  it("keeps a resolved ticket resolved when only the priority changes", async () => {
    const id = await samsTicket();
    const resolved = await request(app).patch(`/api/tickets/${id}`).set(admin).send({ status: "resolved" });

    const res = await request(app).patch(`/api/tickets/${id}`).set(admin).send({ priority: "low" });

    expect(res.body).toMatchObject({ status: "resolved", resolvedAt: resolved.body.resolvedAt });
  });

  it("rejects a priority that doesn't exist", async () => {
    const id = await samsTicket();

    const res = await request(app).patch(`/api/tickets/${id}`).set(admin).send({ priority: "asap" });

    expect(res.status).toBe(400);
    expect(res.body.fields.priority).toBeDefined();
  });

  it("rejects an update with nothing to change", async () => {
    const id = await samsTicket();

    const res = await request(app).patch(`/api/tickets/${id}`).set(admin).send({});

    expect(res.status).toBe(400);
  });

  it("doesn't let an employee change the priority", async () => {
    const id = await samsTicket({ priority: "low" });

    const res = await request(app).patch(`/api/tickets/${id}`).set(sam).send({ priority: "urgent" });
    const { rows } = await pool.query("select priority from tickets where id = $1", [id]);

    expect(res.status).toBe(403);
    expect(rows[0].priority).toBe("low");
  });
});

describe("who can see what", () => {
  it("turns away anyone who isn't logged in", async () => {
    const list = await request(app).get("/api/tickets");
    const create = await request(app).post("/api/tickets").send(goodTicket);

    expect(list.status).toBe(401);
    expect(create.status).toBe(401);
  });

  it("only lists an employee's own tickets", async () => {
    const mine = await samsTicket({ title: "Sam's laptop" });
    const theirs = await request(app)
      .post("/api/tickets")
      .set(casey)
      .send({ ...goodTicket, title: "Casey's laptop" });

    const res = await request(app).get("/api/tickets").set(sam);
    const ids = res.body.map((t: { id: number }) => t.id);

    expect(ids).toContain(mine);
    expect(ids).not.toContain(theirs.body.id);
    expect(res.body.every((t: { requesterName: string }) => t.requesterName === "Sam Rivera")).toBe(
      true,
    );
  });

  it("acts like someone else's ticket doesn't exist", async () => {
    const id = await samsTicket();

    const view = await request(app).get(`/api/tickets/${id}`).set(casey);
    const reply = await request(app)
      .post(`/api/tickets/${id}/comments`)
      .set(casey)
      .send({ body: "can I see this?" });

    expect(view.status).toBe(404);
    expect(reply.status).toBe(404);
  });

  it("doesn't let an employee change a ticket's status, even their own", async () => {
    const id = await samsTicket();

    const res = await request(app).patch(`/api/tickets/${id}`).set(sam).send({ status: "closed" });
    const { rows } = await pool.query("select status from tickets where id = $1", [id]);

    expect(res.status).toBe(403);
    expect(rows[0].status).toBe("open");
  });

  it("lets IT see and reply to everyone's tickets", async () => {
    const samId = await samsTicket();
    const casey1 = await request(app).post("/api/tickets").set(casey).send(goodTicket);

    const list = await request(app).get("/api/tickets").set(admin);
    const reply = await request(app)
      .post(`/api/tickets/${samId}/comments`)
      .set(admin)
      .send({ body: "On my way to Lab B." });

    const ids = list.body.map((t: { id: number }) => t.id);
    expect(ids).toContain(samId);
    expect(ids).toContain(casey1.body.id);
    expect(reply.status).toBe(201);
    expect(reply.body).toMatchObject({ authorName: "Demo Admin", authorRole: "admin" });
  });
});
