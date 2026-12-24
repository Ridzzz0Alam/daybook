import { sql } from "drizzle-orm";
import { check, date, foreignKey, index, integer, jsonb, pgTable, primaryKey, text, time, uuid } from "drizzle-orm/pg-core";
import { instant } from "@/lib/db/columns";
import { dateChecks, dateColumns, hasDue } from "./date-columns";
import { tasks } from "./schema";

/*
 * What a task has besides its dates (ADR 0014). Every row goes with its task, and so also with the user. The task's row
 * has the dates of the current occurrence, which can be a moved one.
 */

/**
 * The rule of a repeating task, and what its occurrences have besides their day. Occurrences from before `repeats_from`
 * are over, except those with a `moved` row.
 */
export const taskRepeats = pgTable(
  "task_repeats",
  {
    taskId: uuid("task_id").primaryKey(),
    userId: uuid("user_id").notNull(),
    rule: text("rule").notNull(),
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    /** Null for an all-day task. A time that the clocks skip cannot be read back from `due_at`, so it is kept here. */
    clockTime: time("clock_time"),
    /** The IANA zone of `clock_time`. */
    timeZone: text("time_zone"),
    /** How many days before the due date the start is. Null without a start. */
    startDaysBefore: integer("start_days_before"),
    /** The start on the clock, as it was entered. Null for an all-day task, or without a start. */
    startTime: time("start_time"),
    repeatsFrom: date("repeats_from", { mode: "string" }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "task_repeats_task_fk",
      columns: [table.taskId, table.userId],
      foreignColumns: [tasks.id, tasks.userId],
    }).onDelete("cascade"),
    index("task_repeats_user_id_idx").on(table.userId),
    // `is null` is never null itself, so the first and the last always decide.
    check("task_repeats_time_zone_check", sql`(${table.timeZone} is null) = (${table.clockTime} is null)`),
    check("task_repeats_start_days_before_check", sql`${table.startDaysBefore} is null or ${table.startDaysBefore} >= 0`),
    check(
      "task_repeats_start_time_check",
      sql`(${table.startTime} is null) = (${table.clockTime} is null or ${table.startDaysBefore} is null)`,
    ),
  ],
);

/** An occurrence that was moved, skipped or completed ahead. `original_date` is the date that the rule gave it. */
export const taskOccurrences = pgTable(
  "task_occurrences",
  {
    taskId: uuid("task_id").notNull(),
    userId: uuid("user_id").notNull(),
    originalDate: date("original_date", { mode: "string" }).notNull(),
    state: text("state").$type<"moved" | "skipped" | "completed">().notNull(),
    ...dateColumns,
  },
  (table) => [
    primaryKey({ name: "task_occurrences_pkey", columns: [table.taskId, table.originalDate] }),
    foreignKey({
      name: "task_occurrences_task_fk",
      columns: [table.taskId, table.userId],
      foreignColumns: [tasks.id, tasks.userId],
    }).onDelete("cascade"),
    ...dateChecks("task_occurrences", table),
    check("task_occurrences_state_check", sql`${table.state} in ('moved', 'skipped', 'completed')`),
    check("task_occurrences_moved_check", sql`(${table.state} = 'moved') = ${hasDue(table)}`),
  ],
);

/** What a task was before its last change that can be undone. The service checks `snapshot` when it reads it. */
export const scheduleUndos = pgTable(
  "schedule_undos",
  {
    taskId: uuid("task_id").primaryKey(),
    userId: uuid("user_id").notNull(),
    changeId: uuid("change_id").notNull(),
    snapshot: jsonb("snapshot").$type<unknown>().notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "schedule_undos_task_fk",
      columns: [table.taskId, table.userId],
      foreignColumns: [tasks.id, tasks.userId],
    }).onDelete("cascade"),
  ],
);
