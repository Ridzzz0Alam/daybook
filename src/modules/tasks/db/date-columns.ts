import { type AnyColumn, type SQL, sql } from "drizzle-orm";
import { check, date, text } from "drizzle-orm/pg-core";
import { instant } from "@/lib/db/columns";

/**
 * The dates of a task, or of an occurrence that was moved (ADR 0013). A `date` comes and goes as text, "2027-03-05":
 * as a JavaScript `Date` it would depend on the server's zone.
 */
export const dateColumns = {
  dueDate: date("due_date", { mode: "string" }),
  dueAt: instant("due_at"),
  startDate: date("start_date", { mode: "string" }),
  startAt: instant("start_at"),
  timeZone: text("time_zone"),
};

type DateColumns = Record<keyof typeof dateColumns, AnyColumn>;

export const hasDue = ({ dueDate, dueAt }: Pick<DateColumns, "dueDate" | "dueAt">): SQL =>
  sql`(${dueDate} is not null or ${dueAt} is not null)`;

/** Postgres accepts a check that gives null, so each of these says what happens to a null. */
export const dateChecks = (tableName: string, table: DateColumns) => [
  check(`${tableName}_due_check`, sql`${table.dueDate} is null or ${table.dueAt} is null`),
  check(
    `${tableName}_start_date_check`,
    sql`${table.startDate} is null or (${table.dueDate} is not null and ${table.startDate} <= ${table.dueDate})`,
  ),
  check(
    `${tableName}_start_at_check`,
    sql`${table.startAt} is null or (${table.dueAt} is not null and ${table.startAt} <= ${table.dueAt})`,
  ),
  check(`${tableName}_time_zone_check`, sql`(${table.timeZone} is null) = (${table.dueAt} is null)`),
];
