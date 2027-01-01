import pg from "pg";
import process from "node:process";

const { Pool } = pg;

function buildPoolConfig() {
  if (process.env.DATABASE_URL) {
    const isLocal = /localhost|127\.0\.0\.1/i.test(process.env.DATABASE_URL);
    return {
      connectionString: process.env.DATABASE_URL,
      max: 10,
      ssl: isLocal && process.env.DB_SSL !== "true"
        ? false
        : { rejectUnauthorized: false },
    };
  }

  return {
    host: process.env.DB_HOST || "localhost",
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "postgres",
    max: 10,
    ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
  };
}

const pool = new Pool(buildPoolConfig());

export async function query(sql, values = []) {
  const result = await pool.query(sql, values);
  return result.rows;
}

export async function execute(sql, values = []) {
  return pool.query(sql, values);
}

export async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export default pool;
