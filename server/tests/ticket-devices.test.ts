import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";
import { loginAsDemoAdmin, loginAsNewEmployee } from "./helpers.js";

const app = createApp();

let admin: Record<string, string>; // IT
let rae: Record<string, string>; // an employee with a laptop
let tom: Record<string, string>; // another employee
let raesLaptop: number;
let spareMonitor: number; // in storage

const ticket = {
  title: "Laptop won't turn on",
  description: "Nothing happens when I press the power button.",
  category: "hardware",
};

async function idOf(email: string) {
  const { rows } = await pool.query("select id from users where lower(email) = $1", [email]);
  return rows[0].id as number;
}

beforeAll(async () => {
  admin = await loginAsDemoAdmin();
  rae = await loginAsNewEmployee(app, "Rae Collins", "rae.collins@example.com");
  tom = await loginAsNewEmployee(app, "Tom Reyes", "tom.reyes@example.com");

  const laptop = await request(app).post("/api/assets").set(admin).send({ name: "Rae's ThinkPad", kind: "laptop" });
  raesLaptop = laptop.body.id;
  await request(app)
    .post(`/api/assets/${raesLaptop}/assign`)
    .set(admin)
    .send({ userId: await idOf("rae.collins@example.com") });

  const monitor = await request(app).post("/api/assets").set(admin).send({ name: "Spare monitor", kind: "monitor" });
  spareMonitor = monitor.body.id;
});

afterAll(async () => {
  await pool.end();
});

describe("tickets about a device", () => {
  it("lets you report a problem with one of your devices", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set(rae)
      .send({ ...ticket, assetId: raesLaptop });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ assetId: raesLaptop, assetName: "Rae's ThinkPad" });
  });

  it("still works without a device", async () => {
    const res = await request(app).post("/api/tickets").set(rae).send(ticket);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ assetId: null, assetName: null });
  });

  it("won't link someone else's device", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set(tom)
      .send({ ...ticket, assetId: raesLaptop });

    expect(res.status).toBe(400);
    expect(res.body.fields.assetId).toBeDefined();
  });

  it("won't link a device that doesn't exist, or a bad id", async () => {
    const missing = await request(app)
      .post("/api/tickets")
      .set(rae)
      .send({ ...ticket, assetId: 999999 });
    const bad = await request(app)
      .post("/api/tickets")
      .set(rae)
      .send({ ...ticket, assetId: "laptop" });

    expect(missing.status).toBe(400);
    expect(bad.status).toBe(400);
  });

  it("lets IT link any device, even one in storage", async () => {
    const res = await request(app)
      .post("/api/tickets")
      .set(admin)
      .send({ ...ticket, title: "Spare monitor has dead pixels", assetId: spareMonitor });

    expect(res.status).toBe(201);
    expect(res.body.assetName).toBe("Spare monitor");
  });

  it("shows the device on the ticket page", async () => {
    const created = await request(app)
      .post("/api/tickets")
      .set(rae)
      .send({ ...ticket, assetId: raesLaptop });

    const res = await request(app).get(`/api/tickets/${created.body.id}`).set(rae);

    expect(res.body).toMatchObject({ assetId: raesLaptop, assetName: "Rae's ThinkPad" });
  });

  it("lists a device's tickets on its page, newest first", async () => {
    const first = await request(app)
      .post("/api/tickets")
      .set(rae)
      .send({ ...ticket, title: "Battery drains fast", assetId: raesLaptop });
    const second = await request(app)
      .post("/api/tickets")
      .set(rae)
      .send({ ...ticket, title: "Keyboard sticky", assetId: raesLaptop });

    const res = await request(app).get(`/api/assets/${raesLaptop}`).set(admin);
    const ids = res.body.tickets.map((t: { id: number }) => t.id);

    expect(ids.indexOf(second.body.id)).toBeLessThan(ids.indexOf(first.body.id));
    expect(res.body.tickets[0]).toMatchObject({ title: "Keyboard sticky", status: "open", requesterName: "Rae Collins" });
  });
});
