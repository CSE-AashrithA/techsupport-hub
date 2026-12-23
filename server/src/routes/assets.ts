import { type Response, Router } from "express";
import type { PoolClient } from "pg";
import { requireAdmin, requireLogin } from "../auth/middleware.js";
import { pool } from "../db.js";
import {
  parseAssetFilters,
  parseId,
  validateAssetUpdate,
  validateHandover,
  validateNewAsset,
} from "../validation.js";

export const assetsRouter = Router();

// every asset route needs someone logged in
assetsRouter.use(requireLogin);

// what the client gets back for a device, renamed to camelCase, with the holder's name
const ASSET_FIELDS = `
  a.id, a.name, a.kind, a.serial_number as "serialNumber", a.condition, a.notes,
  a.holder_id as "holderId", h.name as "holderName",
  a.created_at as "createdAt", a.updated_at as "updatedAt"
`;

// % and _ mean "anything" inside ilike, so a search for "50%" has to escape them
const escapeLike = (text: string) => text.replace(/[\\%_]/g, "\\$&");

type Db = typeof pool | PoolClient;

// one device plus everyone who has had it (newest first), or null if it doesn't exist
async function loadAsset(db: Db, id: number) {
  const asset = await db.query(
    `select ${ASSET_FIELDS}
     from assets a
     left join users h on h.id = a.holder_id
     where a.id = $1`,
    [id],
  );
  if (asset.rows.length === 0) return null;

  const history = await db.query(
    `select aa.id, aa.user_id as "userId", u.name as "userName",
            aa.assigned_at as "assignedAt", aa.returned_at as "returnedAt"
     from asset_assignments aa
     join users u on u.id = aa.user_id
     where aa.asset_id = $1
     order by aa.assigned_at desc, aa.id desc`,
    [id],
  );
  // tickets reported about this device, newest first (helps spot one that keeps breaking)
  const tickets = await db.query(
    `select t.id, t.title, t.status, t.priority, t.created_at as "createdAt", r.name as "requesterName"
     from tickets t
     join users r on r.id = t.requester_id
     where t.asset_id = $1
     order by t.created_at desc, t.id desc`,
    [id],
  );
  return { ...asset.rows[0], history: history.rows, tickets: tickets.rows };
}

// runs some queries as one all-or-nothing change: if anything fails, none of it is saved
async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (err) {
    await client.query("rollback");
    throw err;
  } finally {
    client.release();
  }
}

// closes whoever has the device right now (if anyone) and puts it back in storage
async function takeBack(client: PoolClient, assetId: number) {
  await client.query(
    "update asset_assignments set returned_at = now() where asset_id = $1 and returned_at is null",
    [assetId],
  );
  await client.query("update assets set holder_id = null where id = $1", [assetId]);
}

// a mistake the person can fix, sent back as a 400 from inside a transaction
class Refused extends Error {
  constructor(
    public status: number,
    public body: object,
  ) {
    super("refused");
  }
}

function sendRefusal(err: unknown, res: Response) {
  if (err instanceof Refused) {
    res.status(err.status).json(err.body);
    return true;
  }
  return false;
}

// GET /api/assets/mine  (anyone logged in)
// the devices you have right now. (before /:id, so "mine" isn't read as an id)
assetsRouter.get("/mine", async (req, res) => {
  const { rows } = await pool.query(
    `select ${ASSET_FIELDS},
            (select max(aa.assigned_at) from asset_assignments aa
             where aa.asset_id = a.id and aa.returned_at is null) as "since"
     from assets a
     left join users h on h.id = a.holder_id
     where a.holder_id = $1
     order by lower(a.name), a.id`,
    [req.user!.id],
  );
  res.json(rows);
});

// GET /api/assets?kind=laptop&condition=broken&q=macbook  (IT admins only)
// q looks in the name, the serial number and the holder's name. retired devices go last.
assetsRouter.get("/", requireAdmin, async (req, res) => {
  const filters = parseAssetFilters(req.query);
  if (!filters.ok) {
    res.status(400).json({ error: "Unknown filter", fields: filters.errors });
    return;
  }
  const { kind, condition, search } = filters.value;

  const { rows } = await pool.query(
    `select ${ASSET_FIELDS}
     from assets a
     left join users h on h.id = a.holder_id
     where ($1::text is null or a.kind = $1)
       and ($2::text is null or a.condition = $2)
       and ($3::text is null
            or a.name ilike '%' || $3 || '%'
            or a.serial_number ilike '%' || $3 || '%'
            or h.name ilike '%' || $3 || '%')
     order by (a.condition = 'retired'), lower(a.name), a.id`,
    [kind, condition, search === null ? null : escapeLike(search)],
  );

  res.json(rows);
});

// GET /api/assets/:id  (IT admins only)
assetsRouter.get("/:id", requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Asset id must be a positive number" });
    return;
  }
  const asset = await loadAsset(pool, id);
  if (!asset) {
    res.status(404).json({ error: "Asset not found" });
    return;
  }
  res.json(asset);
});

// 23505 = the database's "already exists": another device has this serial number
function isDuplicateSerial(err: unknown) {
  return (err as { code?: string }).code === "23505";
}

const DUPLICATE_SERIAL = {
  error: "Some fields need fixing",
  fields: { serialNumber: "Another device already has this serial number" },
};

// POST /api/assets  { name, kind, serialNumber?, condition?, notes? }  (IT admins only)
// new devices start in storage (nobody has them yet)
assetsRouter.post("/", requireAdmin, async (req, res) => {
  const result = validateNewAsset(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }

  const { name, kind, serialNumber, condition, notes } = result.value;

  try {
    const { rows } = await pool.query(
      `with created as (
         insert into assets (name, kind, serial_number, condition, notes)
         values ($1, $2, $3, $4, $5)
         returning *
       )
       select ${ASSET_FIELDS}
       from created a
       left join users h on h.id = a.holder_id`,
      [name, kind, serialNumber, condition, notes],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (isDuplicateSerial(err)) {
      res.status(409).json(DUPLICATE_SERIAL);
      return;
    }
    throw err;
  }
});

// PATCH /api/assets/:id  { name?, serialNumber?, condition?, notes? }  (IT admins only)
// retiring a device also takes it back from whoever has it
assetsRouter.patch("/:id", requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Asset id must be a positive number" });
    return;
  }
  const result = validateAssetUpdate(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }
  const change = result.value;

  try {
    const asset = await inTransaction(async (client) => {
      // anything not sent stays as it is. serialNumber can be set back to null, so it gets
      // its own "was it sent?" flag instead of coalesce
      const updated = await client.query(
        `update assets set
           name = coalesce($2, name),
           serial_number = case when $3 then $4 else serial_number end,
           condition = coalesce($5, condition),
           notes = coalesce($6, notes)
         where id = $1
         returning condition`,
        [
          id,
          change.name ?? null,
          change.serialNumber !== undefined,
          change.serialNumber ?? null,
          change.condition ?? null,
          change.notes ?? null,
        ],
      );
      if (updated.rows.length === 0) throw new Refused(404, { error: "Asset not found" });
      if (updated.rows[0].condition === "retired") await takeBack(client, id);
      return loadAsset(client, id);
    });
    res.json(asset);
  } catch (err) {
    if (sendRefusal(err, res)) return;
    if (isDuplicateSerial(err)) {
      res.status(409).json(DUPLICATE_SERIAL);
      return;
    }
    throw err;
  }
});

// POST /api/assets/:id/assign  { userId }  (IT admins only)
// hands the device to someone. if someone else has it, their turn ends first.
assetsRouter.post("/:id/assign", requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Asset id must be a positive number" });
    return;
  }
  const result = validateHandover(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }
  const { userId } = result.value;

  try {
    const asset = await inTransaction(async (client) => {
      // "for update" locks the device row until we're done, so two handovers can't overlap
      const current = await client.query<{ holder_id: number | null; condition: string }>(
        "select holder_id, condition from assets where id = $1 for update",
        [id],
      );
      if (current.rows.length === 0) throw new Refused(404, { error: "Asset not found" });
      if (current.rows[0].condition === "retired") {
        throw new Refused(400, { error: "Retired devices can't be handed out. Change its condition first." });
      }

      const person = await client.query("select 1 from users where id = $1", [userId]);
      if (person.rows.length === 0) {
        throw new Refused(400, { error: "Some fields need fixing", fields: { userId: "That person doesn't have an account" } });
      }

      // already theirs: nothing to do (and no duplicate line in the history)
      if (current.rows[0].holder_id !== userId) {
        await takeBack(client, id);
        await client.query("insert into asset_assignments (asset_id, user_id) values ($1, $2)", [id, userId]);
        await client.query("update assets set holder_id = $2 where id = $1", [id, userId]);
      }
      return loadAsset(client, id);
    });
    res.json(asset);
  } catch (err) {
    if (sendRefusal(err, res)) return;
    throw err;
  }
});

// POST /api/assets/:id/return  (IT admins only)
// the device comes back to IT and goes into storage
assetsRouter.post("/:id/return", requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Asset id must be a positive number" });
    return;
  }

  try {
    const asset = await inTransaction(async (client) => {
      const current = await client.query<{ holder_id: number | null }>(
        "select holder_id from assets where id = $1 for update",
        [id],
      );
      if (current.rows.length === 0) throw new Refused(404, { error: "Asset not found" });
      if (current.rows[0].holder_id === null) {
        throw new Refused(400, { error: "This device is already in storage" });
      }
      await takeBack(client, id);
      return loadAsset(client, id);
    });
    res.json(asset);
  } catch (err) {
    if (sendRefusal(err, res)) return;
    throw err;
  }
});
