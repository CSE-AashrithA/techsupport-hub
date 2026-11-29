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
- [ ] **2. Accounts:** sign up and log in with JWT; users see their own tickets
- [ ] **3. Admin dashboard:** roles, assigning technicians, managing all tickets and users
- [ ] **4. Asset management:** devices, owners, condition and assignment history

## What works so far

- **Report an issue** from a form with category and urgency chips and clear error messages
- **Live ticket queue** on the home page, newest first, with priority and status at a glance
- **Ticket pages** with the full description, a status track (reported → in progress → resolved) and buttons to move the ticket along
- **Updates thread** on each ticket that saves and appears instantly
- **API health pill** in the header showing whether the IT desk (the API and database) is online
- **28 API tests** run against their own separate test database

## Project structure

```
client/        React front end (Vite, TypeScript, Tailwind)
  src/
    components/  reusable pieces like the ticket queue, badges and report form
    pages/       one file per page (home, ticket details, not found)
server/        Express API (TypeScript)
  src/         the app, its routes and input validation
  scripts/     one-off scripts like setting up the database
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

The front end sends `/api` requests to the server automatically while developing, so run both.
The tests create and use their own `techsupport_hub_test` database, so they never touch your real data.

## API

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/health` | Is the API up, and can it reach the database? |
| GET | `/api/tickets?status=&priority=` | List tickets, newest first (both filters optional) |
| POST | `/api/tickets` | Create a ticket: `title`, `description`, `category`, `priority` |
| GET | `/api/tickets/:id` | One ticket with its updates |
| PATCH | `/api/tickets/:id` | Change a ticket's `status` |
| POST | `/api/tickets/:id/comments` | Post an update: `body` |
