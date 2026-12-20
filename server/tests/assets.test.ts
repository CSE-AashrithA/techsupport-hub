import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { pool } from "../src/db.js";
import { loginAsDemoAdmin, loginAsNewEmployee } from "./helpers.js";

const app = createApp();

let admin: Record<string, string>; // IT
let lee: Record<string, string>; // an employee

beforeAll(async () => {
  admin = await loginAsDemoAdmin();
  lee = await loginAsNewEmployee(app, "Lee Park", "lee.park@example.com");
});

afterAll(async () => {
  await pool.end();
});

const laptop = {
  name: "MacBook Pro 14",
  kind: "laptop",
  serialNumber: "C02XL0AAJGH5",
  notes: "16 GB, has the US keyboard",
};

// adds a device and returns what the api sent back
async function addAsset(changes: Record<string, unknown> = {}) {
  const res = await request(app)
    .post("/api/assets")
    .set(admin)
    .send({ ...laptop, ...changes });
  return res.body;
}

describe("POST /api/assets", () => {
  it("adds a device to storage and sends it back", async () => {
    const res = await request(app).post("/api/assets").set(admin).send(laptop);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      name: "MacBook Pro 14",
      kind: "laptop",
      serialNumber: "C02XL0AAJGH5",
      condition: "good",
      notes: "16 GB, has the US keyboard",
      holderId: null,
      holderName: null,
    });
    expect(typeof res.body.id).toBe("number");
  });

  it("works without a serial number or notes", async () => {
    const res = await request(app)
      .post("/api/assets")
      .set(admin)
      .send({ name: "Figma licence", kind: "software", serialNumber: "  ", condition: "new" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ serialNumber: null, notes: "", condition: "new" });
  });

  it("won't add two devices with the same serial number, however it's typed", async () => {
    await addAsset({ serialNumber: "DUPE-123" });

    const res = await request(app)
      .post("/api/assets")
      .set(admin)
      .send({ ...laptop, serialNumber: "dupe-123" });

    expect(res.status).toBe(409);
    expect(res.body.fields.serialNumber).toBeDefined();
  });

  it("rejects a device without a name or with a made-up kind", async () => {
    const res = await request(app)
      .post("/api/assets")
      .set(admin)
      .send({ name: " ", kind: "toaster", serialNumber: null });

    expect(res.status).toBe(400);
    expect(res.body.fields.name).toBeDefined();
    expect(res.body.fields.kind).toBeDefined();
  });

  it("rejects a condition that doesn't exist", async () => {
    const res = await request(app)
      .post("/api/assets")
      .set(admin)
      .send({ ...laptop, serialNumber: null, condition: "shiny" });

    expect(res.status).toBe(400);
    expect(res.body.fields.condition).toBeDefined();
  });
});

describe("GET /api/assets", () => {
  it("lists devices with retired ones last", async () => {
    const retired = await addAsset({ name: "Aaa old ThinkPad", serialNumber: null, condition: "retired" });
    const current = await addAsset({ name: "Zzz Dell monitor", kind: "monitor", serialNumber: null });

    const res = await request(app).get("/api/assets").set(admin);
    const ids = res.body.map((a: { id: number }) => a.id);

    expect(res.status).toBe(200);
    expect(ids.indexOf(current.id)).toBeLessThan(ids.indexOf(retired.id));
  });

  it("filters by kind and condition", async () => {
    const phone = await addAsset({ name: "iPhone 15", kind: "phone", serialNumber: null, condition: "broken" });

    const res = await request(app).get("/api/assets?kind=phone&condition=broken").set(admin);

    expect(res.body.map((a: { id: number }) => a.id)).toContain(phone.id);
    expect(res.body.every((a: { kind: string; condition: string }) => a.kind === "phone" && a.condition === "broken")).toBe(
      true,
    );
  });

  it("searches names and serial numbers", async () => {
    const tablet = await addAsset({ name: "iPad Air (front desk)", kind: "tablet", serialNumber: "DMPX99QQ" });

    const byName = await request(app).get("/api/assets?q=front desk").set(admin);
    const bySerial = await request(app).get("/api/assets?q=px99").set(admin);

    expect(byName.body.map((a: { id: number }) => a.id)).toEqual([tablet.id]);
    expect(bySerial.body.map((a: { id: number }) => a.id)).toEqual([tablet.id]);
  });

  it("treats % in a search as a real percent sign", async () => {
    const res = await request(app).get("/api/assets?q=%25").set(admin);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("rejects a kind that doesn't exist", async () => {
    const res = await request(app).get("/api/assets?kind=spaceship").set(admin);

    expect(res.status).toBe(400);
    expect(res.body.fields.kind).toBeDefined();
  });
});

describe("GET /api/assets/:id", () => {
  it("returns one device with its (empty) history", async () => {
    const asset = await addAsset({ serialNumber: null });

    const res = await request(app).get(`/api/assets/${asset.id}`).set(admin);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: asset.id, name: "MacBook Pro 14", history: [] });
  });

  it("returns 404 for a device that doesn't exist, 400 for a bad id", async () => {
    expect((await request(app).get("/api/assets/999999").set(admin)).status).toBe(404);
    expect((await request(app).get("/api/assets/abc").set(admin)).status).toBe(400);
  });
});

describe("who can manage assets", () => {
  it("is IT only: employees get 403, guests get 401", async () => {
    expect((await request(app).get("/api/assets").set(lee)).status).toBe(403);
    expect((await request(app).post("/api/assets").set(lee).send(laptop)).status).toBe(403);
    expect((await request(app).get("/api/assets")).status).toBe(401);
  });
});
