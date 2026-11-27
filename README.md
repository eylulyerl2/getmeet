# GetMeet

GetMeet is a corporate meeting planning platform. Employees plan meetings from start to finish: when and where the meeting happens, who attends, what will be discussed and presented, and what must be done afterwards.

This is the final project for the **Web Programming 2026** course.

## Team

| Member | Role |
| --- | --- |
| Eylül Yerli | Frontend (React) |
| Yashar Zamani | Backend (Express, authentication, business rules) |
| Nazlı Mutlu | Database (PostgreSQL), admin panel, external API |

## Tech stack

- **Frontend:** React, Vite, React Router
- **Backend:** Node.js, Express
- **Database:** PostgreSQL (with the `pg` library, SQL written by us)
- **External API:** Nager.Date public holiday API

No backend-as-a-service (Supabase, Firebase, etc.) is used. The server, the API and the database connection are written by us.

## Project structure

```
getmeet/
├── client/      # React frontend
├── server/      # Express REST API
├── database/    # schema.sql and seed.sql
└── docs/        # proposal and diagrams
```

## How we work

- `main` always contains working code. Nobody pushes directly to `main`.
- Every feature is developed on its own branch, e.g. `feature/login-page`, `feature/auth-api`.
- When a feature is ready, open a pull request. Another team member reviews it before it is merged.
- Commit messages are short and describe one change, e.g. `feat: add sidebar layout`, `fix: correct room conflict check`.
- Secrets (database password, JWT secret) go into `.env` files, which are never committed. Each folder has a `.env.example` showing which values are needed.

## Getting started

Setup instructions for the client, server and database will be added as each part is built.