import { type Request, Router } from "express";
import { requireAdmin, requireLogin } from "../auth/middleware.js";
import { pool } from "../db.js";
import {
  parseId,
  parseTicketFilters,
  validateAssignment,
  validateNewComment,
  validateNewTicket,
  validateTicketUpdate,
} from "../validation.js";

export const ticketsRouter = Router();

// every ticket route needs someone logged in
ticketsRouter.use(requireLogin);

// what the client gets back for a ticket, renamed to camelCase
const TICKET_FIELDS = `
  t.id, t.title, t.description, t.category, t.priority, t.status,
  t.created_at as "createdAt", t.updated_at as "updatedAt", t.resolved_at as "resolvedAt",
  r.name as "requesterName", t.assignee_id as "assigneeId", a.name as "assigneeName",
  t.asset_id as "assetId", s.name as "assetName"
`;

// employees only get their own tickets, admins get everyone's.
// returns the user id to filter by, or null for "no filter" (used as `$n::bigint is null or ...`)
function onlyTicketsOf(req: Request): number | null {
  return req.user!.role === "admin" ? null : req.user!.id;
}

// GET /api/tickets?status=open&priority=urgent  (both filters are optional)
ticketsRouter.get("/", async (req, res) => {
  const filters = parseTicketFilters(req.query);
  if (!filters.ok) {
    res.status(400).json({ error: "Unknown filter", fields: filters.errors });
    return;
  }

  const { rows } = await pool.query(
    `select ${TICKET_FIELDS}
     from tickets t
     join users r on r.id = t.requester_id
     left join users a on a.id = t.assignee_id
     left join assets s on s.id = t.asset_id
     where ($1::text is null or t.status = $1)
       and ($2::text is null or t.priority = $2)
       and ($3::bigint is null or t.requester_id = $3)
     order by t.created_at desc, t.id desc`,
    [filters.value.status, filters.value.priority, onlyTicketsOf(req)],
  );

  res.json(rows);
});

// GET /api/tickets/:id  (the ticket plus its comments, oldest comment first)
// someone else's ticket gives a 404, not a 403, so employees can't tell which ids exist
ticketsRouter.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Ticket id must be a positive number" });
    return;
  }

  const ticket = await pool.query(
    `select ${TICKET_FIELDS}
     from tickets t
     join users r on r.id = t.requester_id
     left join users a on a.id = t.assignee_id
     left join assets s on s.id = t.asset_id
     where t.id = $1
       and ($2::bigint is null or t.requester_id = $2)`,
    [id, onlyTicketsOf(req)],
  );
  if (ticket.rows.length === 0) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }

  const comments = await pool.query(
    `select c.id, c.body, c.created_at as "createdAt",
            u.name as "authorName", u.role as "authorRole"
     from ticket_comments c
     join users u on u.id = c.author_id
     where c.ticket_id = $1
     order by c.created_at, c.id`,
    [id],
  );

  res.json({ ...ticket.rows[0], comments: comments.rows });
});

// POST /api/tickets  { title, description, category, priority? }
ticketsRouter.post("/", async (req, res) => {
  const result = validateNewTicket(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }

  const { title, description, category, priority, assetId } = result.value;

  // you can only report about a device you have right now (IT can pick any device)
  if (assetId !== null) {
    const device = await pool.query("select holder_id from assets where id = $1", [assetId]);
    const yours = device.rows[0] && (req.user!.role === "admin" || device.rows[0].holder_id === req.user!.id);
    if (!yours) {
      res.status(400).json({
        error: "Some fields need fixing",
        fields: { assetId: "That device isn't one of yours" },
      });
      return;
    }
  }

  const { rows } = await pool.query(
    `with created as (
       insert into tickets (title, description, category, priority, requester_id, asset_id)
       values ($1, $2, $3, $4, $5, $6)
       returning *
     )
     select ${TICKET_FIELDS}
     from created t
     join users r on r.id = t.requester_id
     left join users a on a.id = t.assignee_id
     left join assets s on s.id = t.asset_id`,
    [title, description, category, priority, req.user!.id, assetId],
  );

  res.status(201).json(rows[0]);
});

// POST /api/tickets/:id/comments  { body }
ticketsRouter.post("/:id/comments", async (req, res) => {
  const ticketId = parseId(req.params.id);
  if (ticketId === null) {
    res.status(400).json({ error: "Ticket id must be a positive number" });
    return;
  }

  const result = validateNewComment(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }

  // in one statement: add the comment (only if the ticket exists and this person may see it)
  // and bump the ticket's updated_at, so "last update" on the ticket stays accurate
  const { rows } = await pool.query(
    `with created as (
       insert into ticket_comments (ticket_id, author_id, body)
       select $1, $2, $3
       where exists (
         select 1 from tickets
         where id = $1 and ($4::bigint is null or requester_id = $4)
       )
       returning *
     ),
     touched as (
       update tickets set updated_at = now()
       where id = $1 and exists (select 1 from created)
     )
     select c.id, c.body, c.created_at as "createdAt",
            u.name as "authorName", u.role as "authorRole"
     from created c
     join users u on u.id = c.author_id`,
    [ticketId, req.user!.id, result.value.body, onlyTicketsOf(req)],
  );

  if (rows.length === 0) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }
  res.status(201).json(rows[0]);
});

// PATCH /api/tickets/:id  { status?, priority? }  (IT admins only)
ticketsRouter.patch("/:id", requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Ticket id must be a positive number" });
    return;
  }

  const result = validateTicketUpdate(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }

  // anything not sent stays as it is (coalesce keeps the current value).
  // resolved_at is set the first time a ticket is resolved or closed, and cleared if it's
  // reopened (the database insists those two always agree). updated_at moves on its own.
  const { rows } = await pool.query(
    `with changed as (
       update tickets set
         status = coalesce($2::text, status),
         priority = coalesce($3::text, priority),
         resolved_at = case
           when coalesce($2::text, status) in ('resolved', 'closed') then coalesce(resolved_at, now())
           else null
         end
       where id = $1
       returning *
     )
     select ${TICKET_FIELDS}
     from changed t
     join users r on r.id = t.requester_id
     left join users a on a.id = t.assignee_id
     left join assets s on s.id = t.asset_id`,
    [id, result.value.status, result.value.priority],
  );

  if (rows.length === 0) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }
  res.json(rows[0]);
});

// PATCH /api/tickets/:id/assignee  { assigneeId: number | null }  (IT admins only)
// tickets can only go to someone on the IT team
ticketsRouter.patch("/:id/assignee", requireAdmin, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "Ticket id must be a positive number" });
    return;
  }

  const result = validateAssignment(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }

  const { assigneeId } = result.value;
  if (assigneeId !== null) {
    const tech = await pool.query("select 1 from users where id = $1 and role = 'admin'", [
      assigneeId,
    ]);
    if (tech.rows.length === 0) {
      res.status(400).json({
        error: "Some fields need fixing",
        fields: { assigneeId: "Tickets can only be assigned to someone on the IT team" },
      });
      return;
    }
  }

  const { rows } = await pool.query(
    `with changed as (
       update tickets set assignee_id = $2
       where id = $1
       returning *
     )
     select ${TICKET_FIELDS}
     from changed t
     join users r on r.id = t.requester_id
     left join users a on a.id = t.assignee_id
     left join assets s on s.id = t.asset_id`,
    [id, assigneeId],
  );

  if (rows.length === 0) {
    res.status(404).json({ error: "Ticket not found" });
    return;
  }
  res.json(rows[0]);
});
