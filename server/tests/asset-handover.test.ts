import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";
import { loginAsDemoAdmin, loginAsNewEmployee } from "./helpers.js";

const app = createApp();

let admin: Record<string, string>; // IT
let nina: Record<string, string>; // an employee
let omar: Record<string, string>; // another employee
let ninaId: number;
let omarId: number;

async function idOf(email: string) {
  const { rows } = await pool.query("select id from users where lower(email) = $1", [email]);
  return rows[0].id as number;
}

beforeAll(async () => {
  admin = await loginAsDemoAdmin();
  nina = await loginAsNewEmployee(app, "Nina Torres", "nina.torres@example.com");
  omar = await loginAsNewEmployee(app, "Omar Haddad", "omar.haddad@example.com");
  ninaId = await idOf("nina.torres@example.com");
  omarId = await idOf("omar.haddad@example.com");
});

afterAll(async () => {
  await pool.end();
});

// adds a device in storage and returns its id
async function newDevice(changes: Record<string, unknown> = {}) {
  const res = await request(app)
    .post("/api/assets")
    .set(admin)
    .send({ name: "ThinkPad X1", kind: "laptop", ...changes });
  return res.body.id as number;
}

const handTo = (id: number, userId: number) =>
  request(app).post(`/api/assets/${id}/assign`).set(admin).send({ userId });

describe("handing devices out and taking them back", () => {
  it("hands a device to someone and starts their line in the history", async () => {
    const id = await newDevice();

    const res = await handTo(id, ninaId);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ holderId: ninaId, holderName: "Nina Torres" });
    expect(res.body.history).toHaveLength(1);
    expect(res.body.history[0]).toMatchObject({ userName: "Nina Torres", returnedAt: null });
  });

  it("moving it to someone else ends the first person's turn", async () => {
    const id = await newDevice();
    await handTo(id, ninaId);

    const res = await handTo(id, omarId);

    expect(res.body.holderName).toBe("Omar Haddad");
    expect(res.body.history.map((h: { userName: string }) => h.userName)).toEqual(["Omar Haddad", "Nina Torres"]);
    expect(res.body.history[0].returnedAt).toBeNull();
    expect(res.body.history[1].returnedAt).not.toBeNull();
  });

  it("handing it to the same person twice doesn't add a second line", async () => {
    const id = await newDevice();
    await handTo(id, ninaId);

    const res = await handTo(id, ninaId);

    expect(res.body.history).toHaveLength(1);
  });

  it("takes a device back into storage", async () => {
    const id = await newDevice();
    await handTo(id, ninaId);

    const res = await request(app).post(`/api/assets/${id}/return`).set(admin);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ holderId: null, holderName: null });
    expect(res.body.history[0].returnedAt).not.toBeNull();
  });

  it("won't take back a device that's already in storage", async () => {
    const id = await newDevice();

    const res = await request(app).post(`/api/assets/${id}/return`).set(admin);

    expect(res.status).toBe(400);
  });

  it("won't hand out a retired device", async () => {
    const id = await newDevice({ condition: "retired" });

    const res = await handTo(id, ninaId);

    expect(res.status).toBe(400);
  });

  it("won't hand a device to someone without an account", async () => {
    const id = await newDevice();

    const res = await handTo(id, 999999);

    expect(res.status).toBe(400);
    expect(res.body.fields.userId).toBeDefined();
  });

  it("returns 404 for a device that doesn't exist", async () => {
    expect((await handTo(999999, ninaId)).status).toBe(404);
    expect((await request(app).post("/api/assets/999999/return").set(admin)).status).toBe(404);
  });
});

describe("GET /api/assets/mine", () => {
  it("shows people only the devices they have right now", async () => {
    const monitor = await newDevice({ name: "Dell U2723", kind: "monitor" });
    const phone = await newDevice({ name: "Pixel 8", kind: "phone" });
    await handTo(monitor, ninaId);
    await handTo(phone, omarId);

    const ninas = await request(app).get("/api/assets/mine").set(nina);

    expect(ninas.status).toBe(200);
    const names = ninas.body.map((a: { name: string }) => a.name);
    expect(names).toContain("Dell U2723");
    expect(names).not.toContain("Pixel 8");
    expect(ninas.body.find((a: { name: string }) => a.name === "Dell U2723").since).not.toBeNull();
  });

  it("needs a login", async () => {
    expect((await request(app).get("/api/assets/mine")).status).toBe(401);
  });
});

describe("PATCH /api/assets/:id", () => {
  it("changes the name, condition and notes, and leaves the rest alone", async () => {
    const id = await newDevice({ serialNumber: "KEEP-ME-1" });

    const res = await request(app)
      .patch(`/api/assets/${id}`)
      .set(admin)
      .send({ name: "ThinkPad X1 (cracked screen)", condition: "broken", notes: "Dropped in the car park" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: "ThinkPad X1 (cracked screen)",
      kind: "laptop",
      serialNumber: "KEEP-ME-1",
      condition: "broken",
      notes: "Dropped in the car park",
    });
  });

  it("can clear the serial number", async () => {
    const id = await newDevice({ serialNumber: "CLEAR-ME-1" });

    const res = await request(app).patch(`/api/assets/${id}`).set(admin).send({ serialNumber: "" });

    expect(res.body.serialNumber).toBeNull();
  });

  it("retiring a device takes it back from whoever has it", async () => {
    const id = await newDevice();
    await handTo(id, ninaId);

    const res = await request(app).patch(`/api/assets/${id}`).set(admin).send({ condition: "retired" });

    expect(res.body).toMatchObject({ condition: "retired", holderId: null });
    expect(res.body.history[0].returnedAt).not.toBeNull();
  });

  it("won't give it a serial number another device already has", async () => {
    await newDevice({ serialNumber: "TAKEN-77" });
    const id = await newDevice();

    const res = await request(app).patch(`/api/assets/${id}`).set(admin).send({ serialNumber: "taken-77" });

    expect(res.status).toBe(409);
  });

  it("rejects an update with nothing in it, or a bad condition", async () => {
    const id = await newDevice();

    expect((await request(app).patch(`/api/assets/${id}`).set(admin).send({})).status).toBe(400);
    expect((await request(app).patch(`/api/assets/${id}`).set(admin).send({ condition: "meh" })).status).toBe(400);
  });

  it("returns 404 for a device that doesn't exist", async () => {
    const res = await request(app).patch("/api/assets/999999").set(admin).send({ notes: "hi" });

    expect(res.status).toBe(404);
  });
});

describe("who can hand out devices", () => {
  it("is IT only", async () => {
    const id = await newDevice();

    expect((await request(app).post(`/api/assets/${id}/assign`).set(nina).send({ userId: ninaId })).status).toBe(403);
    expect((await request(app).post(`/api/assets/${id}/return`).set(omar)).status).toBe(403);
    expect((await request(app).patch(`/api/assets/${id}`).set(nina).send({ notes: "mine now" })).status).toBe(403);
  });
});
