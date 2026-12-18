import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * App-wide key/value metadata (for example a schema or seed marker). It belongs to the app, not to a
 * user, so it is the one table without a `user_id` column (see docs/ARCHITECTURE.md, section 3).
 */
export const appMeta = pgTable("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
