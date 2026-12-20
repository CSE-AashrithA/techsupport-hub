import { Router } from "express";
import { requireAdmin, requireLogin } from "../auth/middleware.js";
import { pool } from "../db.js";
import { parseAssetFilters, parseId, validateNewAsset } from "../validation.js";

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
// the device plus everyone who has had it, newest first
assetsRouter.get("/:id", requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Asset id must be a positive number" });
    return;
  }

  const asset = await pool.query(
    `select ${ASSET_FIELDS}
     from assets a
     left join users h on h.id = a.holder_id
     where a.id = $1`,
    [id],
  );
  if (asset.rows.length === 0) {
    res.status(404).json({ error: "Asset not found" });
    return;
  }

  const history = await pool.query(
    `select aa.id, aa.user_id as "userId", u.name as "userName",
            aa.assigned_at as "assignedAt", aa.returned_at as "returnedAt"
     from asset_assignments aa
     join users u on u.id = aa.user_id
     where aa.asset_id = $1
     order by aa.assigned_at desc, aa.id desc`,
    [id],
  );

  res.json({ ...asset.rows[0], history: history.rows });
});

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
    // 23505 = the database's "already exists": another device has this serial number
    if ((err as { code?: string }).code === "23505") {
      res.status(409).json({
        error: "Some fields need fixing",
        fields: { serialNumber: "Another device already has this serial number" },
      });
      return;
    }
    throw err;
  }
});
