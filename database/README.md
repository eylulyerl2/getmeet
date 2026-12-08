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

If the container already exists (for example after a restart), start it with:

```bash
docker start getmeet-db
```

### Option B: Installed PostgreSQL

Create an empty database called `getmeet`:

```bash
psql -U postgres -c "CREATE DATABASE getmeet;"
```

## 2. Create the tables and add the sample data

Run these from the project root (`getmeet/`).

### With Docker (Windows, macOS and Linux)

Copy the files into the container, then run them there:

```bash
docker cp database/schema.sql getmeet-db:/tmp/schema.sql
docker cp database/seed.sql getmeet-db:/tmp/seed.sql
docker exec getmeet-db psql -U postgres -d getmeet -f /tmp/schema.sql
docker exec getmeet-db psql -U postgres -d getmeet -f /tmp/seed.sql
```

> **Why not `docker exec -i ... < database/schema.sql`?** Windows PowerShell does not support the `<` operator, and piping the file with `Get-Content` breaks Turkish characters (for example "Eylül" becomes "Eyl??l"). Copying the file with `docker cp` keeps the file exactly as it is and works the same on every system.

### With installed PostgreSQL

```bash
psql -U postgres -d getmeet -f database/schema.sql
psql -U postgres -d getmeet -f database/seed.sql
```

## 3. Check

```bash
docker exec getmeet-db psql -U postgres -d getmeet -c "SELECT name FROM users ORDER BY id;"
```

You should see 10 users, with Turkish characters shown correctly (Eylül Yerli, Nazlı Mutlu, Ayşe ...).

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

To start again with clean sample data, run the four Docker commands in step 2 again (or both `psql -f` commands for an installed PostgreSQL). `schema.sql` deletes everything first, so the order matters: schema, then seed.