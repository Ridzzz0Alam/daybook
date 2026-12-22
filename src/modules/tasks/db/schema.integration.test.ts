import { type SQL, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { createTestDb } from "@/test/test-database";

// The rules the database itself keeps for lists, tasks and tags (spec 003, T2), tried directly in SQL.
const db = createTestDb();

const ownedTables = ["folders", "lists", "list_columns", "tasks", "tags", "task_tags"];

function insertInto(table: string, values: Record<string, unknown>): SQL {
  const columns = Object.keys(values).map((name) => sql.identifier(name));
  return sql`insert into ${sql.identifier(table)} (${sql.join(columns, sql`, `)})
    values (${sql.join(Object.values(values).map((value) => sql`${value}`), sql`, `)})`;
}

async function insert(table: string, row: Record<string, unknown>): Promise<string> {
  const id = uuidv7();
  await db.execute(insertInto(table, table === "task_tags" ? row : { id, ...row }));
  return id;
}

async function count(query: SQL): Promise<number> {
  const { rows } = await db.execute<{ n: number }>(sql`select count(*)::int as n from ${query}`);
  return rows[0]?.n ?? 0;
}

/** How many rows a user has in each of `ownedTables`. */
async function rowsOf(userId: string): Promise<number[]> {
  const counts = ownedTables.map(
    (table) => sql`(select count(*)::int from ${sql.identifier(table)} where user_id = ${userId})`,
  );
  const { rows } = await db.execute<{ counts: number[] }>(sql`select array[${sql.join(counts, sql`, `)}] as counts`);
  return rows[0]?.counts ?? [];
}

/**
 * Expects the database to refuse a statement because of one constraint. Runs it in a transaction, because `pg` closes
 * the connection when a query outside one fails, and a new connection from CI takes most of a second.
 */
async function expectRefused(statement: SQL, constraint: string): Promise<void> {
  await expect(db.transaction((tx) => tx.execute(statement))).rejects.toMatchObject({ cause: { constraint } });
}

/** One of everything, linked together, plus a second list with its own column. */
async function seed(userId: string) {
  const [folderId, inboxId, listId, columnId, otherColumnId, taskId, tagId] = Array.from({ length: 7 }, () => uuidv7());
  const own = { user_id: userId, position: "a0" };
  // One statement, so one round trip: Postgres checks the keys between the rows when it ends.
  const rows = [
    insertInto("folders", { ...own, id: folderId, name: "Home" }),
    insertInto("lists", { ...own, id: inboxId, name: "Inbox", is_inbox: true }),
    insertInto("lists", { ...own, id: listId, name: "Garden", folder_id: folderId }),
    insertInto("list_columns", { ...own, id: columnId, list_id: listId, name: "Doing" }),
    insertInto("list_columns", { ...own, id: otherColumnId, list_id: inboxId, name: "Later" }),
    insertInto("tasks", { ...own, id: taskId, list_id: listId, column_id: columnId, title: "Water plants" }),
    insertInto("tasks", { ...own, id: uuidv7(), list_id: listId, parent_id: taskId, title: "Fill the can" }),
    insertInto("tags", { user_id: userId, id: tagId, name: "Outside" }),
    insertInto("task_tags", { user_id: userId, tag_id: tagId, task_id: taskId }),
  ].map((row, index) => sql`${sql.identifier(`row_${index}`)} as (${row})`);
  await db.execute(sql`with ${sql.join(rows, sql`, `)} select 1`);
  return { userId, folderId, inboxId, listId, columnId, otherColumnId, taskId, tagId };
}

type Seeded = Awaited<ReturnType<typeof seed>>;

let mine: Seeded;
let theirs: Seeded;

beforeAll(async () => {
  const [me, them] = await createTestUsers(2);
  if (!me || !them) throw new Error("expected two users");
  [mine, theirs] = await Promise.all([seed(me.id), seed(them.id)]);
});

afterAll(async () => {
  await deleteTestUsers([mine, theirs].filter(Boolean).map((user) => user.userId));
});

/** Rows of `mine` that are valid as they are; each case below breaks one thing. */
const valid = {
  folders: () => ({ user_id: mine.userId, name: "F", position: "a1" }),
  lists: () => ({ user_id: mine.userId, name: "L", position: "a1" }),
  list_columns: () => ({ user_id: mine.userId, list_id: mine.listId, name: "C", position: "a1" }),
  tasks: () => ({ user_id: mine.userId, list_id: mine.listId, title: "T", position: "a1" }),
  tags: () => ({ user_id: mine.userId, name: uuidv7() }),
};

type Table = keyof typeof valid;
type Case = [what: string, table: Table, change: () => Record<string, unknown>, constraint: string];

describe.concurrent("the database refuses", () => {
  const links: Case[] = [
    ["a list in another user's folder", "lists", () => ({ folder_id: theirs.folderId }), "lists_folder_fk"],
    ["a column in another user's list", "list_columns", () => ({ list_id: theirs.listId }), "list_columns_list_fk"],
    ["a task in another user's list", "tasks", () => ({ list_id: theirs.listId }), "tasks_list_fk"],
    ["a task in a column of another list", "tasks", () => ({ column_id: mine.otherColumnId }), "tasks_column_fk"],
    ["a task in another user's column", "tasks", () => ({ column_id: theirs.columnId }), "tasks_column_fk"],
    ["a subtask of another user's task", "tasks", () => ({ parent_id: theirs.taskId }), "tasks_parent_fk"],
    ["a second Inbox", "lists", () => ({ is_inbox: true }), "lists_one_inbox_key"],
    ["a tag that differs only in case", "tags", () => ({ name: "OUTSIDE" }), "tags_user_id_lower_name_key"],
  ];
  const values: Case[] = [
    ["an empty folder name", "folders", () => ({ name: "" }), "folders_name_check"],
    ["a folder name of 101 characters", "folders", () => ({ name: "x".repeat(101) }), "folders_name_check"],
    ["an empty list name", "lists", () => ({ name: "" }), "lists_name_check"],
    ["a list name of 101 characters", "lists", () => ({ name: "x".repeat(101) }), "lists_name_check"],
    ["an unknown view", "lists", () => ({ view: "grid" }), "lists_view_check"],
    ["an empty column name", "list_columns", () => ({ name: "" }), "list_columns_name_check"],
    ["a column name of 101 characters", "list_columns", () => ({ name: "x".repeat(101) }), "list_columns_name_check"],
    ["an empty title", "tasks", () => ({ title: "" }), "tasks_title_check"],
    ["a title of 501 characters", "tasks", () => ({ title: "x".repeat(501) }), "tasks_title_check"],
    ["notes of 20,001 characters", "tasks", () => ({ notes: "x".repeat(20_001) }), "tasks_notes_check"],
    ["a priority of 4", "tasks", () => ({ priority: 4 }), "tasks_priority_check"],
    ["a priority of -1", "tasks", () => ({ priority: -1 }), "tasks_priority_check"],
    ["an empty tag name", "tags", () => ({ name: "" }), "tags_name_check"],
    ["a tag name of 51 characters", "tags", () => ({ name: "x".repeat(51) }), "tags_name_check"],
  ];

  it.each([...links, ...values])("%s", async (_what, table, change, constraint) => {
    await expectRefused(insertInto(table, { id: uuidv7(), ...valid[table](), ...change() }), constraint);
  });

  it("another user's tag on a task, and a tag on another user's task", async () => {
    const link = { user_id: mine.userId, tag_id: mine.tagId, task_id: mine.taskId };

    await expectRefused(insertInto("task_tags", { ...link, tag_id: theirs.tagId }), "task_tags_tag_fk");
    await expectRefused(insertInto("task_tags", { ...link, task_id: theirs.taskId }), "task_tags_task_fk");
  });

  it.each([
    ["list", "lists", () => mine.listId, "tasks_list_fk"],
    ["column", "list_columns", () => mine.columnId, "tasks_column_fk"],
    ["parent task", "tasks", () => mine.taskId, "tasks_parent_fk"],
    ["folder", "folders", () => mine.folderId, "lists_folder_fk"],
  ] as const)("deleting a %s that is still in use", async (_what, table, id, constraint) => {
    await expectRefused(sql`delete from ${sql.identifier(table)} where id = ${id()}`, constraint);
  });
});

describe("the database accepts", () => {
  it("the longest allowed values, and the same tag name for another user", async () => {
    const name = "x".repeat(100);

    await insert("folders", { ...valid.folders(), name });
    await insert("lists", { ...valid.lists(), name, view: "board" });
    await insert("list_columns", { ...valid.list_columns(), name });
    await insert("tasks", { ...valid.tasks(), title: "x".repeat(500), notes: "x".repeat(20_000), priority: 3 });
    await insert("tags", { ...valid.tags(), name: "é".repeat(50) });
    await insert("tags", { user_id: theirs.userId, name: "é".repeat(50) });
  });
});

describe("positions", () => {
  it("sort by byte", async () => {
    const listId = await insert("lists", valid.lists());
    for (const position of ["aa", "a0", "Zz", "aB"]) {
      await insert("tasks", { ...valid.tasks(), list_id: listId, position });
    }

    const { rows } = await db.execute(sql`select position from tasks where list_id = ${listId} order by position`);

    expect(rows.map((row) => row.position)).toEqual(["Zz", "a0", "aB", "aa"]);
  });

  it("use the byte order in every table that has them", async () => {
    const { rows } = await db.execute(
      sql`select table_name, collation_name from information_schema.columns
        where table_schema = 'public' and column_name = 'position' order by table_name`,
    );

    expect(rows).toEqual(
      ["folders", "list_columns", "lists", "tasks"].map((table_name) => ({ table_name, collation_name: "C" })),
    );
  });
});

describe("search column", () => {
  it("ignores accents and case, and ranks title words above notes", async () => {
    const taskId = await insert("tasks", { ...valid.tasks(), title: "Café VISIT", notes: "Crème brûlée" });
    const matches = (query: string) =>
      count(sql`tasks where id = ${taskId} and search @@ to_tsquery('public.daybook', ${query})`);

    expect(await matches("cafe:A & visit:A & creme:B & brulee:B")).toBe(1);
    expect(await matches("creme:A")).toBe(0);
    expect(await matches("caf:*")).toBe(1);
  });
});

describe("deleting", () => {
  it("a list takes its columns, and a tag or task takes only its links", async () => {
    const listId = await insert("lists", valid.lists());
    await insert("list_columns", { ...valid.list_columns(), list_id: listId });
    const [keptTask, goneTask] = [await insert("tasks", valid.tasks()), await insert("tasks", valid.tasks())];
    const [keptTag, goneTag] = [await insert("tags", valid.tags()), await insert("tags", valid.tags())];
    await insert("task_tags", { user_id: mine.userId, task_id: keptTask, tag_id: goneTag });
    await insert("task_tags", { user_id: mine.userId, task_id: goneTask, tag_id: keptTag });

    await db.execute(sql`delete from lists where id = ${listId}`);
    await db.execute(sql`delete from tags where id = ${goneTag}`);
    await db.execute(sql`delete from tasks where id = ${goneTask}`);

    expect(await count(sql`list_columns where list_id = ${listId}`)).toBe(0);
    expect(await count(sql`task_tags where task_id in (${keptTask}, ${goneTask})`)).toBe(0);
    expect(await count(sql`tasks where id = ${keptTask}`)).toBe(1);
    expect(await count(sql`tags where id = ${keptTag}`)).toBe(1);
  });

  it("a user takes all their rows and nobody else's", async () => {
    const [user] = await createTestUsers(1);
    if (!user) throw new Error("expected a user");
    await seed(user.id);
    expect(await rowsOf(user.id)).toEqual([1, 2, 2, 2, 1, 1]);
    const theirsBefore = await rowsOf(theirs.userId);

    await deleteTestUsers([user.id]);

    expect(await rowsOf(user.id)).toEqual([0, 0, 0, 0, 0, 0]);
    expect(await rowsOf(theirs.userId)).toEqual(theirsBefore);
  });
});
