import { Pool } from "pg";

declare global {
  var __ariaPgPool: Pool | undefined;
}

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (!global.__ariaPgPool) {
    global.__ariaPgPool = new Pool({
      connectionString,
      max: 5,
    });
  }
  return global.__ariaPgPool;
}
