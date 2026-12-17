import type { NextFunction, Request, Response } from "express";
import { pool } from "../db.js";
import { type AuthUser, verifyToken } from "./tokens.js";

// lets every route read req.user (undefined when nobody is logged in)
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// reads "Authorization: Bearer <token>" if there is one.
// no header = carry on as a guest. a bad or expired token = 401, so the browser knows to log in again.
// the token proves who you are, but your name and role come fresh from the database, so a role
// change on the team page (or an account that's gone) takes effect right away.
export async function readUser(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header) return next();

  const [scheme, token] = header.split(" ");
  const user = scheme === "Bearer" && token ? await verifyToken(token) : null;
  if (!user) {
    res.status(401).json({ error: "Your session has expired. Log in again." });
    return;
  }

  const { rows } = await pool.query<{ name: string; role: AuthUser["role"] }>(
    "select name, role from users where id = $1",
    [user.id],
  );
  if (!rows[0]) {
    res.status(401).json({ error: "Your session has expired. Log in again." });
    return;
  }

  req.user = { id: user.id, name: rows[0].name, role: rows[0].role };
  next();
}

// for routes where guests aren't allowed
export function requireLogin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    res.status(401).json({ error: "Log in first." });
    return;
  }
  next();
}

// for things only IT admins can do (changing a ticket's status, for now)
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "admin") {
    res.status(403).json({ error: "Only IT admins can do that." });
    return;
  }
  next();
}
