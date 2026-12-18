import mysql from "mysql2/promise";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import { getServerEnv } from "~/config/env.server";
import * as schema from "./schema";

export type AppDatabase = MySql2Database<typeof schema>;

let poolInstance: mysql.Pool | null = null;
let dbInstance: AppDatabase | null = null;

/**
 * Creates or returns the singleton MySQL connection pool.
 */
export function getPool(): mysql.Pool {
  if (poolInstance) {
    return poolInstance;
  }
  const env = getServerEnv();
  poolInstance = mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: env.DB_SSL ? { rejectUnauthorized: false } : undefined,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    decimalNumbers: false,
  });
  return poolInstance;
}

/**
 * Returns the singleton Drizzle ORM instance bound to our MySQL pool and schema.
 */
export function getDb(): AppDatabase {
  if (dbInstance) {
    return dbInstance;
  }
  dbInstance = drizzle(getPool(), { schema, mode: "default" });
  return dbInstance;
}

/**
 * Verifies MySQL database connectivity.
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  const pool = getPool();
  const connection = await pool.getConnection();
  try {
    await connection.ping();
    return true;
  } finally {
    connection.release();
  }
}

export { schema };
