import { sql } from "drizzle-orm";
import { check, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { fieldClocks, timestamps } from "@/lib/db/columns";
import { users } from "@/modules/auth/db/schema";

/** Which tasks have a tag is in `task_tags`, owned by the tasks module. */
export const tags = pgTable(
  "tags",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    fieldClocks: fieldClocks(),
    ...timestamps,
  },
  (table) => [
    unique("tags_id_user_id_key").on(table.id, table.userId),
    uniqueIndex("tags_user_id_lower_name_key").on(table.userId, sql`lower(${table.name})`),
    check("tags_name_check", sql`char_length(${table.name}) between 1 and 50`),
  ],
);
