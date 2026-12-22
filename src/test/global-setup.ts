import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createPool } from "../lib/db/client";
import { parseTestDatabaseUrl } from "./test-database";

/** Brings the test database up to the latest migration once, before any test file runs. */
export default async function setup(): Promise<void> {
  const pool = createPool(parseTestDatabaseUrl(process.env));
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder: "./drizzle" });
  } finally {
    await pool.end();
  }
}
