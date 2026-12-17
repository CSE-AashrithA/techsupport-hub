// makes someone an IT admin (or back into an employee)
// run it with: npm run set-role -w server -- you@example.com admin
//         or:  npm run set-role -w server -- you@example.com employee
import "dotenv/config";
import { pool } from "../src/db.js";

const [email, role] = process.argv.slice(2);

if (!email || (role !== "admin" && role !== "employee")) {
  console.error("usage: npm run set-role -w server -- <email> <admin|employee>");
  process.exit(1);
}

try {
  const { rows } = await pool.query<{ name: string }>(
    "update users set role = $2 where lower(email) = lower($1) returning name",
    [email.trim(), role],
  );

  if (rows.length === 0) {
    console.error(`no account uses ${email}. sign up on the website first.`);
    process.exitCode = 1;
  } else {
    console.log(`${rows[0].name} is now ${role === "admin" ? "an IT admin" : "an employee"}.`);
    // the api checks roles on every request, but the website remembers yours from when you logged in
    console.log("it works right away. log out and back in on the website to see the new buttons.");
  }
} catch (err) {
  if ((err as { code?: string }).code === "ECONNREFUSED") {
    console.error("couldn't reach PostgreSQL. start it with: brew services start postgresql@16");
  } else {
    console.error(err);
  }
  process.exitCode = 1;
} finally {
  await pool.end();
}
