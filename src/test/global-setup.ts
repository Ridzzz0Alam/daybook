import { migrate } from "drizzle-orm/neon-http/migrator";
import { createTestDb } from "./test-database";

/** Brings the test database up to the latest migration once, before any test file runs. */
export default async function setup(): Promise<void> {
  await migrate(createTestDb(), { migrationsFolder: "./drizzle" });
}
