import { sql } from "drizzle-orm";
import { check, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "@/modules/auth/db/schema";

/**
 * One row per user, so `user_id` is the key. `time_zone` is an IANA name, null until the browser's zone is
 * detected or the user picks one (reads fall back to UTC). `week_start` uses `Date#getDay` numbering:
 * 0 Sunday, 1 Monday (default), 6 Saturday. The service arrives in spec 002, T7.
 */
export const userSettings = pgTable(
  "user_settings",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    timeZone: text("time_zone"),
    weekStart: smallint("week_start").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [check("user_settings_week_start_check", sql`${table.weekStart} in (0, 1, 6)`)],
);
