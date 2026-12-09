import { Router } from "express";
import { requireAdmin, requireLogin } from "../auth/middleware.js";
import { pool } from "../db.js";

export const usersRouter = Router();

// GET /api/users/technicians  (IT admins only)
// everyone a ticket can be assigned to, for the "assign to" picker
usersRouter.get("/technicians", requireLogin, requireAdmin, async (_req, res) => {
  const { rows } = await pool.query(
    "select id, name from users where role = 'admin' order by name, id",
  );
  res.json(rows);
});
