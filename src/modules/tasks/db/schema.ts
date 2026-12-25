import { type SQL, sql } from "drizzle-orm";
import { type AnyPgColumn, check, date, foreignKey, index, pgTable, primaryKey, smallint, text, unique, uuid } from "drizzle-orm/pg-core";
import { fieldClocks, instant, positionKey, softDelete, timestamps, tsvector } from "@/lib/db/columns";
import { users } from "@/modules/auth/db/schema";
import { listColumns, lists } from "@/modules/lists/db/schema";
import { tags } from "@/modules/tags/db/schema";
import type { Priority } from "../domain/tasks";
import { dateChecks, dateColumns, hasDue } from "./date-columns";

/**
 * The words of a text for `search`. Postgres reads "milk/eggs" and "anna@example.com" as one word each, so ASCII
 * punctuation becomes spaces first. `toTsQuery` does the same to what the user searches for.
 */
const wordsOf = (column: AnyPgColumn) =>
  sql`to_tsvector('public.daybook'::regconfig, translate(${column}, '!"#$%&''()*+,-./:;<=>?@[\\]^_\`{|}~', repeat(' ', 32)))`;

/**
 * Tasks and subtasks (rows with a `parent_id`). `completed_at` says whether a task is done. `priority` is 0 none,
 * 1 low, 2 medium, 3 high. The rest of what a repeating task has is in `schedule-schema.ts`. Postgres fills `search`
 * itself, with the `daybook` configuration from migration 0002.
 */
export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    listId: uuid("list_id").notNull(),
    parentId: uuid("parent_id"),
    columnId: uuid("column_id"),
    title: text("title").notNull(),
    notes: text("notes").notNull().default(""),
    priority: smallint("priority").$type<Priority>().notNull().default(0),
    position: positionKey("position").notNull(),
    completedAt: instant("completed_at"),
    ...dateColumns,
    /** On a repeating task and its completed copies: the date that the rule gave the occurrence, also after it was moved. */
    occurrenceDate: date("occurrence_date", { mode: "string" }),
    /** On a completed copy: the repeating task. On a subtask of one: the subtask it was copied from. */
    repeatOf: uuid("repeat_of"),
    ...softDelete,
    fieldClocks: fieldClocks(),
    search: tsvector("search")
      .notNull()
      .generatedAlwaysAs(
        (): SQL =>
          sql`setweight(${wordsOf(tasks.title)}, 'A') || setweight(${wordsOf(tasks.notes)}, 'B')`,
      ),
    ...timestamps,
  },
  (table) => [
    unique("tasks_id_user_id_key").on(table.id, table.userId),
    // These four do not cascade, so forgetting a task when its list, column, parent or repeating task goes is an error,
    // not a loss.
    foreignKey({
      name: "tasks_list_fk",
      columns: [table.listId, table.userId],
      foreignColumns: [lists.id, lists.userId],
    }),
    foreignKey({
      name: "tasks_column_fk",
      columns: [table.columnId, table.listId, table.userId],
      foreignColumns: [listColumns.id, listColumns.listId, listColumns.userId],
    }),
    foreignKey({
      name: "tasks_parent_fk",
      columns: [table.parentId, table.userId],
      foreignColumns: [table.id, table.userId],
    }),
    foreignKey({
      name: "tasks_repeat_of_fk",
      columns: [table.repeatOf, table.userId],
      foreignColumns: [table.id, table.userId],
    }),
    // `nullsFirst()` is what a plain `order by ... desc` means; Drizzle's default would not match it.
    index("tasks_open_idx")
      .on(table.userId, table.listId, table.position, table.id)
      .where(sql`${table.completedAt} is null and ${table.deletedAt} is null and ${table.parentId} is null`),
    index("tasks_completed_idx")
      .on(table.userId, table.listId, table.completedAt.desc().nullsFirst(), table.id)
      .where(sql`${table.completedAt} is not null and ${table.deletedAt} is null and ${table.parentId} is null`),
    index("tasks_position_idx").on(table.userId, table.listId, table.position),
    index("tasks_subtasks_idx")
      .on(table.userId, table.parentId, table.position)
      .where(sql`${table.parentId} is not null`),
    index("tasks_trash_idx")
      .on(table.userId, table.deletedAt.desc().nullsFirst(), table.id)
      .where(sql`${table.deletionId} = ${table.id}`),
    index("tasks_deletion_idx")
      .on(table.userId, table.deletionId)
      .where(sql`${table.deletedAt} is not null`),
    index("tasks_search_idx").using("gin", table.search),
    index("tasks_due_date_idx")
      .on(table.userId, table.dueDate, table.id)
      .where(sql`${table.deletedAt} is null and ${table.dueDate} is not null`),
    index("tasks_due_at_idx")
      .on(table.userId, table.dueAt, table.id)
      .where(sql`${table.deletedAt} is null and ${table.dueAt} is not null`),
    index("tasks_start_idx")
      .on(table.userId, table.id)
      .where(sql`${table.deletedAt} is null and (${table.startDate} is not null or ${table.startAt} is not null)`),
    index("tasks_repeat_of_idx")
      .on(table.userId, table.repeatOf)
      .where(sql`${table.repeatOf} is not null`),
    check("tasks_title_check", sql`char_length(${table.title}) between 1 and 500`),
    check("tasks_notes_check", sql`char_length(${table.notes}) <= 20000`),
    check("tasks_priority_check", sql`${table.priority} between 0 and 3`),
    ...dateChecks("tasks", table),
    // A start needs a due date, so this covers both.
    check("tasks_subtask_dates_check", sql`${table.parentId} is null or not ${hasDue(table)}`),
  ],
);

/** The tags on a task. Rows go when the tag or the task goes, and so also when the user does. */
export const taskTags = pgTable(
  "task_tags",
  {
    tagId: uuid("tag_id").notNull(),
    taskId: uuid("task_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (table) => [
    primaryKey({ name: "task_tags_pkey", columns: [table.tagId, table.taskId] }),
    foreignKey({
      name: "task_tags_tag_fk",
      columns: [table.tagId, table.userId],
      foreignColumns: [tags.id, tags.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "task_tags_task_fk",
      columns: [table.taskId, table.userId],
      foreignColumns: [tasks.id, tasks.userId],
    }).onDelete("cascade"),
    index("task_tags_task_id_idx").on(table.taskId),
  ],
);
