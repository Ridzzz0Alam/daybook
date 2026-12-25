import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, pgTable, text, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { fieldClocks, positionKey, softDelete, timestamps } from "@/lib/db/columns";
import { users } from "@/modules/auth/db/schema";

/*
 * Keys between our own tables include `user_id`, so the database refuses a link to another user's row.
 * The unique (id, user_id) constraints exist only as targets for those keys.
 */

export const folders = pgTable(
  "folders",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: positionKey("position").notNull(),
    fieldClocks: fieldClocks(),
    ...timestamps,
  },
  (table) => [
    unique("folders_id_user_id_key").on(table.id, table.userId),
    index("folders_user_id_position_idx").on(table.userId, table.position),
    check("folders_name_check", sql`char_length(${table.name}) between 1 and 100`),
  ],
);

export const lists = pgTable(
  "lists",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    folderId: uuid("folder_id"),
    name: text("name").notNull(),
    position: positionKey("position").notNull(),
    isInbox: boolean("is_inbox").notNull().default(false),
    view: text("view", { enum: ["list", "board"] }).notNull().default("list"),
    ...softDelete,
    fieldClocks: fieldClocks(),
    ...timestamps,
  },
  (table) => [
    unique("lists_id_user_id_key").on(table.id, table.userId),
    // No cascade: the service moves the lists out of a folder before it deletes the folder.
    foreignKey({
      name: "lists_folder_fk",
      columns: [table.folderId, table.userId],
      foreignColumns: [folders.id, folders.userId],
    }),
    uniqueIndex("lists_one_inbox_key").on(table.userId).where(sql`${table.isInbox}`),
    index("lists_user_id_position_idx").on(table.userId, table.position),
    index("lists_trash_idx")
      .on(table.userId, table.deletedAt.desc().nullsFirst(), table.id)
      .where(sql`${table.deletionId} = ${table.id}`),
    check("lists_name_check", sql`char_length(${table.name}) between 1 and 100`),
    check("lists_view_check", sql`${table.view} in ('list', 'board')`),
  ],
);

/** The columns of a list's board. */
export const listColumns = pgTable(
  "list_columns",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    listId: uuid("list_id").notNull(),
    name: text("name").notNull(),
    position: positionKey("position").notNull(),
    fieldClocks: fieldClocks(),
    ...timestamps,
  },
  (table) => [
    // Includes the list, so that a task can only be in a column of its own list.
    unique("list_columns_id_list_id_user_id_key").on(table.id, table.listId, table.userId),
    foreignKey({
      name: "list_columns_list_fk",
      columns: [table.listId, table.userId],
      foreignColumns: [lists.id, lists.userId],
    }).onDelete("cascade"),
    index("list_columns_user_id_list_id_position_idx").on(table.userId, table.listId, table.position),
    check("list_columns_name_check", sql`char_length(${table.name}) between 1 and 100`),
  ],
);
