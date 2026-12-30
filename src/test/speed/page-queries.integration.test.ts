import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createPool } from "@/lib/db/client";
import { parseTestDatabaseUrl } from "../test-database";
import { explain, readPlan } from "./explain";
import { findTarget, PAGE_QUERIES } from "./page-queries";
import { findSpeedUser, writeUsers } from "./write";

/** Fewer than the 10,000 of the speed proof, to be quick, but enough that reading the whole table costs more. */
const TASKS_PER_USER = 4_000;

const pool = createPool(parseTestDatabaseUrl(process.env));
const checked = PAGE_QUERIES.filter(({ index }) => index);
const plans = new Map<string, string>();

// Everything happens in one transaction that is never saved: other tests on this database do not see these rows, and
// nothing is left to delete, also when the run breaks off.
beforeAll(async () => {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const db = drizzle({ client });
    const emails = [1, 2].map(() => `test-${randomUUID()}@example.test`);
    await writeUsers(db, emails, TASKS_PER_USER);
    // What autovacuum does after such a change. New rows wait in a part of the search index that is slow to read, and
    // Postgres would count that against the index.
    await client.query("select gin_clean_pending_list('tasks_search_idx')");
    // The numbers of the changes, which otherwise come with the commit.
    await client.query("set constraints all immediate");
    await client.query("analyze lists, list_columns, tags, tasks, task_tags, task_repeats, task_occurrences, sync_changes, sync_counters");

    const user = await findSpeedUser(db, emails[0]);
    if (!user) throw new Error("expected a user");
    const target = await findTarget(db, user, TASKS_PER_USER);
    for (const { name, statement, run } of checked) plans.set(name, await explain(client, (tx) => run(tx, target), { statement }));
  } finally {
    // Closes the connection, which also ends the transaction if this fails.
    await client.query("rollback").finally(() => client.release(true));
  }
}, 60_000);

afterAll(() => pool.end());

describe("the queries behind a list page, a tag page, search, the trash, the calendar and sync", () => {
  it.each(checked)("$page, $name: uses $index", ({ name, index }) => {
    const plan = plans.get(name) ?? "";
    const { indexes, scansTasks } = readPlan(plan);
    expect(indexes.some((used) => [index].flat().includes(used)), plan).toBe(true);
    expect(scansTasks, plan).toBe(false);
  });
});
