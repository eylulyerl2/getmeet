# GetMeet

GetMeet is a corporate meeting planning platform. Employees plan meetings from start to finish: when and where the meeting happens, who attends, what will be discussed and presented, and what must be done afterwards.

This is the final project for the **Web Programming 2026** course.

**GitHub repository:** https://github.com/eylulyerl2/getmeet

## Team

| Member | Role |
| --- | --- |
| Eylül Yerli | Frontend (React) |
| Yashar Zamani | Backend (Express, authentication, business rules) |
| Nazlı Mutlu | Database (PostgreSQL), admin panel, external API |

## Tech stack

- **Frontend:** React, Vite, React Router, lucide-react (icons)
- **Backend:** Node.js, Express, bcrypt, jsonwebtoken, express-validator, express-rate-limit, helmet, cors
- **Database:** PostgreSQL 16 (with the `pg` library, SQL written by us), run in Docker during development
- **External API:** Nager.Date public holiday API (called only by our server)

No backend-as-a-service (Supabase, Firebase, etc.) is used. The server, the API and the database connection are written by us.

## Project structure

```
getmeet/
├── client/      # React frontend
├── server/      # Express REST API
├── database/    # schema.sql and seed.sql
└── docs/        # project proposal
```

## Features

- Registration with the company email domain, login with JWT, two roles (Admin and Employee)
- Online, in-person and hybrid meetings; the form lists only the rooms that are free at that time
- Invitations with Accept / Decline / Maybe, pre-meeting briefing, agenda with presenters and materials
- Business rules on the server: room, organiser and participant conflicts, room capacity, agenda length, time rules
- Public holiday warning (Nager.Date)
- Meeting notes and action items, My Action Items page
- Dashboard with readiness indicators for each meeting
- Profile with password change; admin pages to manage buildings, floors, rooms and users

The full list of features, endpoints and business rules is in the proposal in `docs/`.

## How we work

- `main` always contains working code. Nobody pushes directly to `main`.
- Every feature is developed on its own branch, e.g. `feature/login-page`, `feature/auth-api`.
- When a feature is ready, open a pull request. Another team member reviews it before it is merged.
- Commit messages are short and describe one change, e.g. `feat: add sidebar layout`, `fix: correct room conflict check`.
- Secrets (database password, JWT secret) go into `.env` files, which are never committed. Each folder has a `.env.example` showing which values are needed.

## Getting started

### Requirements

- [Node.js](https://nodejs.org/) 20 or newer
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or an installed PostgreSQL 16)
- Git

### 1. Get the code

```bash
git clone https://github.com/eylulyerl2/getmeet.git
cd getmeet
```

### 2. Database

Start PostgreSQL in Docker and load the tables and the sample data. The exact commands, also for an installed PostgreSQL, are in [`database/README.md`](database/README.md). In short:

```bash
docker run --name getmeet-db -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=getmeet123 -e POSTGRES_DB=getmeet -p 5433:5432 -v getmeet-data:/var/lib/postgresql/data --restart unless-stopped -d postgres:16
docker cp database/schema.sql getmeet-db:/tmp/schema.sql
docker cp database/seed.sql getmeet-db:/tmp/seed.sql
docker exec getmeet-db psql -U postgres -d getmeet -f /tmp/schema.sql
docker exec getmeet-db psql -U postgres -d getmeet -f /tmp/seed.sql
```

The sample meetings are placed around the day the seed is run. If the dashboard looks empty a few days later, run the last four commands again to start from fresh sample data.

### 3. Server (Express API)

```bash
cd server
npm install
```

Copy `server/.env.example` to `server/.env` and fill in the values:

- `DB_PASSWORD`: the database password (`getmeet123` with the Docker command above)
- `JWT_SECRET`: a long random string, **at least 32 characters** (the server does not start with a shorter one)
- `ALLOWED_EMAIL_DOMAIN`: the company email domain allowed to register (`acme.com` for the sample data)

Then start the server:

```bash
npm run dev
```

It runs on http://localhost:4000. Check it at http://localhost:4000/api/health.

### 4. Client (React app)

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173. The client uses http://localhost:4000 as the API address; another address can be set with `VITE_API_URL` in `client/.env`.

### 5. Sample accounts

Every sample account has the password `password123`.

| Account | Email |
| --- | --- |
| Admin | `admin@acme.com` |
| Employees | `eylul@acme.com`, `nazli@acme.com`, `yashar@acme.com`, `mehmet@acme.com`, `ayse@acme.com`, `can@acme.com`, `zeynep@acme.com`, `elif@acme.com`, `burak@acme.com` |

### Daily start

1. Open Docker Desktop and run `docker start getmeet-db`.
2. `cd server` and `npm run dev`.
3. In another terminal: `cd client` and `npm run dev`.

The holiday check needs an internet connection, because the server asks the Nager.Date API. Without it the app still works; only the holiday warning is not shown.

### Lint

```bash
cd client
npm run lint
```