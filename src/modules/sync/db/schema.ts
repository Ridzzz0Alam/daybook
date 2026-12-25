import { sql } from "drizzle-orm";
import { bigint, boolean, check, foreignKey, index, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { fieldClocks, instant } from "@/lib/db/columns";
import { users } from "@/modules/auth/db/schema";
import { tasks } from "@/modules/tasks/db/schema";

const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

/** One row for each user. A trigger counts `last` up, when a transaction with changes commits. */
export const syncCounters = pgTable("sync_counters", {
  userId: userId().primaryKey(),
  last: bigint("last", { mode: "number" }).notNull().default(0),
  /** The latest clock that counted for any change of this user (`limitHlc`). */
  latestHlc: text("latest_hlc"),
});

/**
 * When each synced row last changed, as a number of its user. Triggers write it (migration 0007), so no service can forget it.
 * A row stays when the thing itself is deleted: that is how devices hear of it, and how a late change finds out.
 */
export const syncChanges = pgTable(
  "sync_changes",
  {
    userId: userId(),
    entity: text("entity", { enum: ["folder", "list", "column", "tag", "task", "noteVersion"] }).notNull(),
    id: uuid("id").notNull(),
    /** Null only inside the transaction that made the change. */
    seq: bigint("seq", { mode: "number" }),
  },
  (table) => [
    primaryKey({ name: "sync_changes_pkey", columns: [table.userId, table.entity, table.id] }),
    index("sync_changes_seq_idx").on(table.userId, table.seq, table.entity, table.id),
  ],
);

/** Every change of a device that was handled, with the answer it got. So one that arrives again counts once. */
export const syncMutations = pgTable(
  "sync_mutations",
  {
    userId: userId(),
    id: uuid("id").notNull(),
    status: text("status", { enum: ["done", "merged", "rejected"] }).notNull(),
    code: text("code", { enum: ["invalid", "not_found", "gone", "out_of_date", "taken"] }),
    /** For a new tag that became another one: its own id, and that of the other. */
    mergedFrom: uuid("merged_from"),
    mergedInto: uuid("merged_into"),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: "sync_mutations_pkey", columns: [table.userId, table.id] }),
    index("sync_mutations_merged_idx")
      .on(table.userId, table.mergedFrom)
      .where(sql`${table.mergedFrom} is not null`),
    check("sync_mutations_code_check", sql`(${table.status} = 'rejected') = (${table.code} is not null)`),
    check(
      "sync_mutations_merged_check",
      sql`(${table.status} = 'merged') = (${table.mergedFrom} is not null and ${table.mergedInto} is not null)`,
    ),
  ],
);

/** Notes that lost against others, written on two devices without knowing of each other. */
export const noteVersions = pgTable(
  "note_versions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id").notNull(),
    taskId: uuid("task_id").notNull(),
    text: text("text").notNull(),
    /** The clock of this text. Null if it is from before there were clocks. */
    hlc: text("hlc"),
    dismissed: boolean("dismissed").notNull().default(false),
    fieldClocks: fieldClocks(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: "note_versions_task_fk",
      columns: [table.taskId, table.userId],
      foreignColumns: [tasks.id, tasks.userId],
    }).onDelete("cascade"),
    index("note_versions_task_id_idx").on(table.taskId),
  ],
);
