import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { lists } from "@/modules/lists/db/schema";
import { tasks } from "@/modules/tasks/db/schema";
import { db, deleteUsers, invalid, newUser, rowsOf } from "@/modules/tasks/service/test-data";
import { describeIsolation } from "@/test/tenancy";
import type { TrashItem } from "../domain/trash";
import { seedNamedList, seedWork } from "./test-data";
import { deleteList, deleteTask, restoreTask } from "./trash";
import * as trashPage from "./trash-page";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { getTrash } = trashPage;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

async function pageOf(userId: string, after?: unknown) {
  const page = await getTrash(userId, { after });
  if (!page.ok) throw new Error(page.error);
  return page;
}

describe("getTrash", () => {
  it("shows what was deleted, the latest first, and counts what went with it", async () => {
    const { userId, inboxId, workId, ids } = await seedWork();
    expect(await pageOf(userId)).toEqual({ ok: true, items: [], next: null });

    await deleteTask(userId, { id: ids.I });
    await deleteTask(userId, { id: ids.s });
    await deleteTask(userId, { id: ids.A });
    await deleteList(userId, { id: workId });

    const deletedAt = expect.any(Date);
    const inWork = { kind: "task", deletedAt, listId: workId, listName: "Work", isListDeleted: true };
    expect((await pageOf(userId)).items).toEqual([
      { kind: "list", id: workId, name: "Work", deletedAt, taskCount: 2 },
      { ...inWork, id: ids.A, name: "A", parentId: null, subtaskCount: 1 },
      { ...inWork, id: ids.s, name: "s", parentId: ids.A, subtaskCount: 0 },
      {
        kind: "task",
        id: ids.I,
        name: "I",
        deletedAt,
        parentId: null,
        subtaskCount: 0,
        listId: inboxId,
        listName: "Inbox",
        isListDeleted: false,
      },
    ]);
  });

  it("shows every item once over several pages, also with equal dates and an item restored in between", async () => {
    const userId = await newUser();
    const listId = await seedNamedList(userId, "Inbox", "a0", true);
    // Three dates for 120 items, so that pages end between items of the same date.
    const at = (index: number) => new Date(Date.UTC(2026, 0, 1 + (index % 3)));
    const items = Array.from({ length: 120 }, (_, index) => ({ id: uuidv7(), userId, position: "a1", deletedAt: at(index) }));
    const rows = items.map((item) => ({ ...item, deletionId: item.id }));
    await db.insert(lists).values(rows.slice(0, 60).map((row) => ({ ...row, name: "L" })));
    await db.insert(tasks).values(rows.slice(60).map((row) => ({ ...row, title: "T", listId })));

    const seen: TrashItem[] = [];
    let after: unknown;
    do {
      // As a browser sends it.
      const page = await pageOf(userId, after && JSON.parse(JSON.stringify(after)));
      seen.push(...page.items);
      const lastTask = page.items.findLast((item) => item.kind === "task");
      if (!after && lastTask) await restoreTask(userId, { id: lastTask.id });
      after = page.next ?? undefined;
    } while (after);

    expect(seen).toHaveLength(120);
    expect(new Set(seen.map((item) => item.id)).size).toBe(120);
    const times = seen.map((item) => item.deletedAt.getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it("refuses a wrong cursor", async () => {
    const userId = await newUser();
    for (const after of ["x", { id: uuidv7() }, { id: uuidv7(), deletedAt: "" }, { id: "x", deletedAt: new Date() }]) {
      expect(await getTrash(userId, { after })).toEqual(invalid("after"));
    }
  });
});

const id = uuidv7();
describeIsolation(trashPage, {
  getTrash: {
    seed: async (userId) => {
      const listId = await seedNamedList(userId, "Home", "a0");
      const row = { id, userId, listId, title: `Secret ${id}`, position: "a0", deletedAt: new Date(), deletionId: id };
      await db.insert(tasks).values(row);
      return { markers: [id, row.title] };
    },
    call: (fn, otherUserId) => fn(otherUserId, {}),
    snapshot: rowsOf,
  },
});
