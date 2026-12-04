import type { NextFunction, Request, Response } from "express";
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
export async function readUser(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header) return next();

  const [scheme, token] = header.split(" ");
  const user = scheme === "Bearer" && token ? await verifyToken(token) : null;
  if (!user) {
    res.status(401).json({ error: "Your session has expired. Log in again." });
    return;
  }

  req.user = user;
  next();
}
