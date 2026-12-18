import { createDb, type Db } from "../lib/db/client";

/** Integration tests run against the Neon `test` branch, never the `dev` or production database. */
export function getTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      "TEST_DATABASE_URL is missing. Set it in .env.local to the Neon `test` branch URL (see .env.example).",
    );
  }
  return url;
}

export function createTestDb(): Db {
  return createDb(getTestDatabaseUrl());
}
