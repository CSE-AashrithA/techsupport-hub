import { Router } from "express";
import { requireAdmin, requireLogin } from "../auth/middleware.js";
import { pool } from "../db.js";
import { parseId, validateRoleChange } from "../validation.js";

export const usersRouter = Router();

// everything here is for the IT team only
usersRouter.use(requireLogin, requireAdmin);

const USER_FIELDS = `
  u.id, u.name, u.email, u.role, u.created_at as "createdAt",
  (select count(*) from tickets t where t.requester_id = u.id)::int as "reported",
  (select count(*) from tickets t
    where t.assignee_id = u.id and t.status in ('open', 'in_progress'))::int as "active"
`;

// GET /api/users  (IT admins only)
// every account, IT first, then by name. never includes password hashes.
usersRouter.get("/", async (_req, res) => {
  const { rows } = await pool.query(
    `select ${USER_FIELDS}
     from users u
     order by (u.role = 'admin') desc, lower(u.name), u.id`,
  );
  res.json(rows);
});

// GET /api/users/technicians  (IT admins only)
// everyone a ticket can be assigned to, for the "assign to" picker
usersRouter.get("/technicians", async (_req, res) => {
  const { rows } = await pool.query(
    "select id, name from users where role = 'admin' order by name, id",
  );
  res.json(rows);
});

// PATCH /api/users/:id/role  { role: "admin" | "employee" }  (IT admins only)
usersRouter.patch("/:id/role", async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    res.status(400).json({ error: "User id must be a positive number" });
    return;
  }

  const result = validateRoleChange(req.body);
  if (!result.ok) {
    res.status(400).json({ error: "Some fields need fixing", fields: result.errors });
    return;
  }

  // so the IT desk can never lock itself out
  if (id === req.user!.id) {
    res.status(400).json({ error: "You can't change your own role. Ask someone else on the IT team." });
    return;
  }

  const { role } = result.value;

  // in one statement: change the role, and if they're leaving the IT team, hand their
  // unfinished tickets back to the queue so nothing is stuck with someone who can't work on it
  const { rows } = await pool.query(
    `with changed as (
       update users set role = $2 where id = $1 returning id
     ),
     released as (
       update tickets set assignee_id = null
       where $2 = 'employee'
         and assignee_id in (select id from changed)
         and status in ('open', 'in_progress')
       returning id
     )
     select (select count(*) from changed)::int as "found",
            (select count(*) from released)::int as "released"`,
    [id, role],
  );

  if (rows[0].found === 0) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const user = await pool.query(`select ${USER_FIELDS} from users u where u.id = $1`, [id]);
  res.json({ ...user.rows[0], releasedTickets: rows[0].released });
});
