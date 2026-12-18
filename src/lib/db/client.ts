import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { getEnv } from "@/lib/env";

export type Db = NeonHttpDatabase;

/** Creates a Drizzle client over Neon's HTTP driver: one HTTP request per query, no pool to manage. */
export function createDb(databaseUrl: string): Db {
  return drizzle(databaseUrl);
}

let cachedDb: Db | undefined;

/** The app's database client, built on first use from the validated `DATABASE_URL`. */
export function getDb(): Db {
  cachedDb ??= createDb(getEnv().DATABASE_URL);
  return cachedDb;
}
