# TechSupport Hub

A full-stack internal help desk. Employees report IT issues, and the IT support team manages, prioritizes and resolves them, like the ticketing systems real companies use.

## How it works

1. An employee creates an account and logs in.
2. They submit a support ticket, such as "My laptop cannot connect to Wi-Fi", with a category, priority, details and an optional screenshot.
3. An IT admin sees the ticket on a dashboard, assigns it to a technician, posts updates and marks it resolved.
4. Employees can follow their tickets' status and history.
5. Admins can also track company devices (laptops, monitors, software) and who they are assigned to.

## Main pages

| Page | Purpose |
| --- | --- |
| Login / Sign up | Secure accounts |
| User dashboard | Create tickets and see their status |
| Create ticket | Category, description, priority, optional screenshot |
| Ticket details | Comments, status updates, assigned technician |
| Admin dashboard | Manage all tickets, users and priorities |
| Asset management | Devices, owners, condition and assignment history |

## Tech stack

| Part | Technology |
| --- | --- |
| Front end | React + TypeScript (Vite) |
| Styling | Tailwind CSS |
| Back end | Node.js + Express |
| Database | PostgreSQL |
| Authentication | JWT with role-based access control |
| Hosting | Vercel (front end), Render (API) |
| Design | Figma |

## Roadmap

- [x] **1. Tickets:** create, list, filter and view tickets; status updates and comments
- [x] **2. Accounts:** sign up and log in with JWT; users see their own tickets
- [x] **3. Admin dashboard:** roles, assigning technicians, managing all tickets and users
- [x] **4. Asset management:** devices, owners, condition and assignment history

## What works so far

- **Accounts:** sign up and log in, with passwords hashed using scrypt and a JWT that keeps you logged in after a refresh
- **Private tickets:** employees only see and reply to their own tickets, while IT admins see everyone's
- **Roles:** only IT admins can change a ticket's status, and the API enforces it (not just the buttons)
- **Floating report bar** on every page: pick a category, describe the problem, send. Or "report a similar issue" from an old ticket
- **Ticket board** with Open, In progress and Resolved columns, filters, search (press `/`), and a soft glow on urgent tickets
- **Quick actions** for IT on each card: assign to me, change priority, copy link
- **Assigning tickets** to someone on the IT team from the ticket page
- **Dashboard** with live numbers: open, urgent, unassigned, average time to fix, tickets fixed per day, and each technician's workload
- **Team page** where IT admins see every account and move people on or off the IT team (changes apply right away)
- **Asset management:** IT tracks laptops, monitors, phones and software licences, hands them out, takes them back and retires them, with a full history of who had each one
- **Your devices** on the home page, and tickets can say which device they're about, so IT can spot one that keeps breaking
- **Report an issue** from a form with category and urgency chips and clear error messages
- **Live ticket queue** on the home page, newest first, with priority and status at a glance
- **Ticket pages** with the full description, a status track (reported → in progress → resolved) and buttons to move the ticket along
- **Updates thread** on each ticket that saves and appears instantly
- **API health pill** in the header showing whether the IT desk (the API and database) is online
- **128 API tests** run against their own separate test database

## Project structure

```
client/        React front end (Vite, TypeScript, Tailwind)
  src/
    components/  reusable pieces like the ticket queue, badges and report form
    pages/       one file per page (tickets, dashboard, team, assets, login, sign up and more)
server/        Express API (TypeScript)
  src/         the app, its routes, input validation and auth (passwords, tokens)
  scripts/     one-off scripts like setting up the database or making someone an admin
  tests/       API tests (Vitest + Supertest)
  db/          database schema and demo data
```

## Running it locally

You'll need [Node.js](https://nodejs.org) 20 or newer and [PostgreSQL](https://www.postgresql.org) 16.
On a Mac with Homebrew:

```bash
brew install postgresql@16
brew services start postgresql@16   # starts now and on every login
```

Then:

```bash
# install everything for both the client and the server
npm install

# copy the example settings (the defaults work with a local PostgreSQL)
cp server/.env.example server/.env

# create the database, its tables and the demo users
npm run db:setup -w server

# run the API tests
npm test

# start the API on http://localhost:4000
npm run dev:server

# in a second terminal, start the front end on http://localhost:5173
npm run dev:client
```

### Making yourself an IT admin

Everyone who signs up starts as an employee. To give an account IT admin powers:

```bash
npm run set-role -w server -- you@example.com admin
```

Then log out and back in on the website. Use `employee` instead of `admin` to undo it.

The front end sends `/api` requests to the server automatically while developing, so run both.
The tests create and use their own `techsupport_hub_test` database, so they never touch your real data.

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | Is the API up, and can it reach the database? |
| POST | `/api/auth/signup` | Create an employee account: `name`, `email`, `password` |
| POST | `/api/auth/login` | Log in with `email` and `password`, returns a token |
| GET | `/api/tickets?status=&priority=` | List tickets, newest first (employees get only their own) |
| POST | `/api/tickets` | Create a ticket: `title`, `description`, `category`, `priority`, and optionally `assetId` (a device you have) |
| GET | `/api/tickets/:id` | One ticket with its updates |
| PATCH | `/api/tickets/:id` | Change a ticket's `status` and/or `priority` (IT admins only) |
| PATCH | `/api/tickets/:id/assignee` | Assign a ticket to someone on the IT team, or `null` to unassign (IT admins only) |
| GET | `/api/users` | Every account with its role and ticket counts (IT admins only) |
| PATCH | `/api/users/:id/role` | Make someone an IT admin or an employee. You can't change your own role (IT admins only) |
| GET | `/api/users/technicians` | Everyone a ticket can be assigned to (IT admins only) |
| GET | `/api/assets?kind=&condition=&q=` | Company devices, retired last; `q` searches name, serial number and who has it (IT admins only) |
| POST | `/api/assets` | Add a device: `name`, `kind`, `serialNumber`, `condition`, `notes` (IT admins only) |
| GET | `/api/assets/:id` | One device with everyone who has had it and its tickets (IT admins only) |
| PATCH | `/api/assets/:id` | Change a device's `name`, `serialNumber`, `condition` or `notes`. Retiring it takes it back (IT admins only) |
| POST | `/api/assets/:id/assign` | Hand a device to someone: `userId` (IT admins only) |
| POST | `/api/assets/:id/return` | Take a device back into storage (IT admins only) |
| GET | `/api/assets/mine` | The devices you have right now |
| GET | `/api/stats` | Numbers for the dashboard: open, urgent, unassigned, average fix time, resolved per day, by category, workload (IT admins only) |
| POST | `/api/tickets/:id/comments` | Post an update: `body` |
