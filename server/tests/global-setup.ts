import pg from "pg";
import { setupDatabase } from "../src/setup-database.js";

// runs once before all tests: builds the test database, empties the ticket and asset tables
// and removes any accounts created by earlier test runs
export default async function () {
  const url = process.env.DATABASE_URL!;
  try {
    await setupDatabase(url, () => {});
  } catch (err) {
    if ((err as { code?: string }).code === "ECONNREFUSED") {
      throw new Error("the tests need PostgreSQL running. open Postgres.app and try again.");
    }
    throw err;
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("truncate ticket_comments, tickets, asset_assignments, assets restart identity");
    // remove accounts made by earlier test runs, keeping the two demo users
    await client.query("delete from users where email not like '%@techsupport.local'");
  } finally {
    await client.end();
  }
}
