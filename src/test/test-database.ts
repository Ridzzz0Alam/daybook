import { createDb, type Db } from "../lib/db/client";
import { postgresUrl } from "../lib/env";

/** Neon gives each branch one host; its pooled URL adds `-pooler` to the first label of that host. */
function neonBranchHost(url: string): string {
  return new URL(url).hostname.replace(/-pooler(?=\.)/, "");
}

/**
 * Integration tests run against the Neon `test` branch, never the `dev` or production database.
 * Refuses a URL on the same branch host as DATABASE_URL (direct or pooled).
 */
export function parseTestDatabaseUrl(source: Record<string, string | undefined>): string {
  const result = postgresUrl.safeParse(source.TEST_DATABASE_URL);
  if (!result.success) {
    throw new Error(
      `TEST_DATABASE_URL ${result.error.issues[0]?.message}. Set it in .env.local to the Neon \`test\` branch URL (see .env.example).`,
    );
  }
  const testUrl = result.data;
  const appUrl = source.DATABASE_URL;
  if (appUrl && URL.canParse(appUrl) && neonBranchHost(appUrl) === neonBranchHost(testUrl)) {
    throw new Error(
      "TEST_DATABASE_URL points at the same database host as DATABASE_URL. Use the Neon `test` branch URL.",
    );
  }
  return testUrl;
}

export function createTestDb(): Db {
  return createDb(parseTestDatabaseUrl(process.env));
}
