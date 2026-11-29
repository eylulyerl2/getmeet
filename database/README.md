# GetMeet database

PostgreSQL schema and sample data for GetMeet.

| File | What it does |
| --- | --- |
| `schema.sql` | Creates the 9 tables. Running it again deletes all tables and data and creates them from scratch. |
| `seed.sql` | Adds sample departments, users, buildings, rooms, meetings, agenda items and action items. Run it after `schema.sql`. |

## 1. Start PostgreSQL

You can use either Docker or a normal PostgreSQL installation.

### Option A: Docker

```bash
docker run --name getmeet-db -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=getmeet123 -e POSTGRES_DB=getmeet -p 5433:5432 -v getmeet-data:/var/lib/postgresql/data --restart unless-stopped -d postgres:16
```

### Option B: Installed PostgreSQL

Create an empty database called `getmeet`:

```bash
psql -U postgres -c "CREATE DATABASE getmeet;"
```

## 2. Create the tables and add the sample data

Run these from the project root (`getmeet/`).

With Docker:

```bash
docker exec -i getmeet-db psql -U postgres -d getmeet < database/schema.sql
docker exec -i getmeet-db psql -U postgres -d getmeet < database/seed.sql
```

With installed PostgreSQL:

```bash
psql -U postgres -d getmeet -f database/schema.sql
psql -U postgres -d getmeet -f database/seed.sql
```

## Sample accounts

Every sample user has the password **`password123`**.

| Email | Role |
| --- | --- |
| `admin@acme.com` | Admin |
| `eylul@acme.com` | Employee (presents in today's Q4 Sales Review) |
| `nazli@acme.com` | Employee |
| `yashar@acme.com` | Employee |

The other sample employees are Mehmet, Ayşe, Can, Zeynep, Elif and Burak (`firstname@acme.com`). Meeting times in `seed.sql` are relative to the current day, so the dashboard always has meetings for today.

## Reset the database

To start again with clean sample data, run both files again in the same order.