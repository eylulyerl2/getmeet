import pg from "pg";

const { Pool } = pg;

// One shared pool of database connections for the whole server.
// The values come from the .env file.
export const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});