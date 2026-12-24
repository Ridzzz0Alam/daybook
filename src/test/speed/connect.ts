import type { PoolClient } from "pg";
import { createPool } from "@/lib/db/client";
import { postgresUrl } from "@/lib/env";
import { parseTestDatabaseUrl } from "../test-database";

type Env = Readonly<Record<string, string | undefined>>;

/**
 * The URL of the Neon `test` branch, by the guard of the integration tests. That guard has nothing to compare with if
 * DATABASE_URL is not there, so here it must be.
 */
function speedDatabaseUrl(env: Env): string {
  const testUrl = parseTestDatabaseUrl(env);
  if (!postgresUrl.safeParse(env.DATABASE_URL).success) {
    throw new Error("DATABASE_URL is missing or not a Postgres URL. It is needed to check that TEST_DATABASE_URL is another database.");
  }
  return testUrl;
}

/** Every user on `test` has an address at example.test. `dev` and production have a person who signed in with Google. */
async function refuseRealUsers(client: PoolClient): Promise<void> {
  const { rows } = await client.query<{ found: boolean }>(
    "select exists (select from users where email not like '%@example.test') as found",
  );
  if (rows[0]?.found !== false) {
    throw new Error("TEST_DATABASE_URL has a real user, so it is not the Neon `test` branch. Nothing was changed.");
  }
}

/** Runs `work` on one connection to the `test` database, and refuses any other database before it. */
export async function withTestDatabase(env: Env, work: (client: PoolClient) => Promise<void>): Promise<void> {
  const pool = createPool(speedDatabaseUrl(env), "direct");
  try {
    const client = await pool.connect();
    try {
      await refuseRealUsers(client);
      await work(client);
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}
