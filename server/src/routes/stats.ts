import { Router } from "express";
import { requireAdmin, requireLogin } from "../auth/middleware.js";
import { pool } from "../db.js";

export const statsRouter = Router();

// GET /api/stats  (IT admins only)
// the numbers behind the dashboard. everything is worked out in the database, so it stays
// quick however many tickets there are.
statsRouter.get("/", requireLogin, requireAdmin, async (_req, res) => {
  const [totals, perDay, byCategory, workload] = await Promise.all([
    // right now: what's waiting, and how long fixes have taken over the last 30 days
    pool.query(
      `select
         count(*) filter (where status = 'open') as "open",
         count(*) filter (where status = 'in_progress') as "inProgress",
         count(*) filter (where status in ('open', 'in_progress') and priority = 'urgent') as "urgent",
         count(*) filter (where status in ('open', 'in_progress') and assignee_id is null) as "unassigned",
         round(
           (extract(epoch from avg(resolved_at - created_at)
             filter (where resolved_at > now() - interval '30 days')) / 3600)::numeric,
           1
         )::float8 as "avgFixHours"
       from tickets`,
    ),

    // tickets resolved on each of the last 7 days, oldest first, with 0 for quiet days
    pool.query(
      `select to_char(day, 'YYYY-MM-DD') as "day", count(t.id)::int as "count"
       from generate_series((current_date - 6)::timestamptz, current_date::timestamptz, interval '1 day') as day
       left join tickets t on t.resolved_at >= day and t.resolved_at < day + interval '1 day'
       group by day
       order by day`,
    ),

    // unfinished tickets by category, biggest first
    pool.query(
      `select category, count(*)::int as "count"
       from tickets
       where status in ('open', 'in_progress')
       group by category
       order by count(*) desc, category`,
    ),

    // how many unfinished tickets each person on the IT team has (0 included)
    pool.query(
      `select u.id, u.name, count(t.id)::int as "active"
       from users u
       left join tickets t on t.assignee_id = u.id and t.status in ('open', 'in_progress')
       where u.role = 'admin'
       group by u.id
       order by count(t.id) desc, u.name`,
    ),
  ]);

  res.json({
    ...totals.rows[0],
    resolvedPerDay: perDay.rows,
    byCategory: byCategory.rows,
    workload: workload.rows,
  });
});
