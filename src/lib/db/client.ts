import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgQueryResultHKT } from "drizzle-orm/node-postgres";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { getEnv } from "@/lib/env";

/** The app's client, or a transaction it opened: queries take either. */
export type Db = PgDatabase<NodePgQueryResultHKT>;

/**
 * The address the app connects to. `DATABASE_URL` is Neon's direct address, which migrations need; the app goes
 * through Neon's pooler, so that many function instances do not use up the database's connections (ADR 0009).
 */
export function appConnectionString(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  if (!url.hostname.endsWith(".neon.tech")) return databaseUrl;
  url.hostname = url.hostname.replace(/^([^.]+?)(?:-pooler)?\./, "$1-pooler.");
  // pg already checks the certificate under `require`, but warns that its next major version will not.
  url.searchParams.set("sslmode", "verify-full");
  return url.href;
}

export function createPool(databaseUrl: string): Pool {
  const pool = new Pool({
    connectionString: appConnectionString(databaseUrl),
    max: 5,
    // Short, because an attached pool keeps the Vercel function awake until its idle connections close.
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  });
  // Without a listener, losing an idle connection would end the process. The pool replaces it by itself.
  pool.on("error", (error) => console.error(`Database: idle connection lost: ${error.message}`));
  return pool;
}

export function createDb(databaseUrl: string): Db {
  return drizzle({ client: createPool(databaseUrl) });
}

let cachedDb: Db | undefined;

/** The app's database client, built on first use from the validated `DATABASE_URL`. */
export function getDb(): Db {
  if (!cachedDb) {
    const pool = createPool(getEnv().DATABASE_URL);
    // Closes idle connections before Vercel suspends the function; does nothing elsewhere.
    attachDatabasePool(pool);
    cachedDb = drizzle({ client: pool });
  }
  return cachedDb;
}
