import { generateNKeysBetween } from "fractional-indexing";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteTag } from "@/modules/tags/service/tags";
import { deleteTask, restoreTask } from "@/modules/trash/service/trash";
import { describeIsolation, type IsolationCase } from "@/test/tenancy";
import { tasks, taskTags } from "../db/schema";
import { getOpenTasks, getTaggedTaskCount, getTaggedTasks, getTask, PAGE_SIZE } from "./task-pages";
import * as taskTagsService from "./task-tags";
import {
  db,
  deleteUsers,
  invalid,
  missing,
  newUser,
  rowsOf,
  seedList,
  seedTag,
  seedTasks,
  taskTagsOf,
} from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { addTagToTask, removeTagFromTask } = taskTagsService;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

async function titlesWith(userId: string, tagId: string): Promise<string[]> {
  const page = await getTaggedTasks(userId, { tagId });
  if (!page.ok) throw new Error(page.error);
  return page.tasks.map((task) => task.title);
}

describe("tags on tasks", () => {
  it("adds and removes tags, once each, and shows them in lists, details and subtasks", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const { A } = await seedTasks(userId, listId, ["A"]);
    const { Sub } = await seedTasks(userId, listId, ["Sub"], { parentId: A });
    const home = await seedTag(userId, "home");
    const work = await seedTag(userId, "work");

    for (const tagId of [home, work, home]) expect(await addTagToTask(userId, { id: A, tagId })).toEqual({ ok: true });
    await addTagToTask(userId, { id: Sub, tagId: work });
    expect(await getOpenTasks(userId, { listId })).toMatchObject({ tasks: [{ id: A, tagIds: [home, work] }] });
    expect(await getTask(userId, { id: A })).toMatchObject({
      task: { tagIds: [home, work] },
      subtasks: [{ id: Sub, tagIds: [work] }],
    });

    for (let i = 0; i < 2; i += 1) expect(await removeTagFromTask(userId, { id: A, tagId: home })).toEqual({ ok: true });
    expect(await getTask(userId, { id: A })).toMatchObject({ task: { tagIds: [work] } });
  });

  it("answers the same for another user's task or tag as for an unknown one, and stores nothing", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const { Mine } = await seedTasks(userId, await seedList(userId), ["Mine"]);
    const { Theirs } = await seedTasks(otherId, await seedList(otherId), ["Theirs"]);
    const mine = await seedTag(userId, "mine");
    const theirs = await seedTag(otherId, "theirs", Theirs);

    for (const id of [Theirs, uuidv7()]) {
      expect(await addTagToTask(userId, { id, tagId: mine })).toEqual(missing);
      expect(await removeTagFromTask(userId, { id, tagId: theirs })).toEqual(missing);
    }
    for (const tagId of [theirs, uuidv7()]) {
      expect(await addTagToTask(userId, { id: Mine, tagId })).toEqual(missing);
      expect(await getTaggedTasks(userId, { tagId })).toEqual(missing);
      expect(await getTaggedTaskCount(userId, { tagId })).toEqual(missing);
    }
    expect(await taskTagsOf(userId)).toEqual([]);
    expect(await taskTagsOf(otherId)).toHaveLength(1);
    expect(await addTagToTask(userId, { id: "x", tagId: "y" })).toEqual(invalid("id", "tagId"));
  });

  it("hides tasks in the trash from the tag, and restores them with it", async () => {
    const userId = await newUser();
    const { A, B } = await seedTasks(userId, await seedList(userId), ["A", "B"]);
    const { Sub } = await seedTasks(userId, await seedList(userId), ["Sub"], {});
    const tagId = await seedTag(userId, "home", A, B, Sub);

    await deleteTask(userId, { id: B });
    expect(await titlesWith(userId, tagId)).toEqual(["Sub", "A"]);
    expect(await getTaggedTaskCount(userId, { tagId })).toEqual({ ok: true, count: 2 });
    expect(await addTagToTask(userId, { id: B, tagId })).toEqual(missing);
    expect(await restoreTask(userId, { id: B })).toMatchObject({ ok: true, task: { tagIds: [tagId] } });
    expect(await titlesWith(userId, tagId)).toEqual(["Sub", "B", "A"]);
  });

  it("changes nothing about the tasks of a tag that is deleted", async () => {
    const userId = await newUser();
    const { A } = await seedTasks(userId, await seedList(userId), ["A"]);
    const tagId = await seedTag(userId, "home", A);
    const other = await seedTag(userId, "work", A);
    const before = await rowsOf(userId);

    expect(await deleteTag(userId, { id: tagId })).toEqual({ ok: true });
    expect(await rowsOf(userId)).toEqual(before);
    expect(await taskTagsOf(userId)).toEqual([{ userId, taskId: A, tagId: other }]);
  });
});

describe("getTaggedTasks", () => {
  it("pages through every list, newest first, with completed tasks and subtasks", async () => {
    const userId = await newUser();
    const listIds = [await seedList(userId), await seedList(userId, "a1")];
    const count = PAGE_SIZE + 20;
    const rows = generateNKeysBetween(null, null, count).map((position, index) => ({
      id: uuidv7(),
      userId,
      listId: listIds[index % 2] ?? "",
      title: `${index}`,
      position,
      completedAt: index % 3 === 0 ? new Date() : null,
    }));
    await db.insert(tasks).values(rows);
    const { Sub } = await seedTasks(userId, listIds[0] ?? "", ["Sub"], { parentId: rows[0]?.id });
    await seedTasks(userId, listIds[0] ?? "", ["Without the tag"]);
    const tagId = await seedTag(userId, "home");
    await db.insert(taskTags).values([...rows.map(({ id }) => id), Sub].map((taskId) => ({ userId, tagId, taskId })));

    const first = await getTaggedTasks(userId, { tagId });
    if (!first.ok || !first.next) throw new Error("expected a first page and a next one");
    expect(await getTaggedTaskCount(userId, { tagId })).toEqual({ ok: true, count: count + 1 });
    // Something newer and something deleted between two pages move nothing.
    const { New } = await seedTasks(userId, listIds[1] ?? "", ["New"]);
    await addTagToTask(userId, { id: New, tagId });
    const second = await getTaggedTasks(userId, { tagId, after: first.next });
    if (!second.ok) throw new Error(second.error);

    expect(first.tasks).toHaveLength(PAGE_SIZE);
    expect(second.next).toBeNull();
    const expected = [Sub, ...rows.map(({ id }) => id).reverse()];
    expect([...first.tasks, ...second.tasks].map(({ id }) => id)).toEqual(expected);
  });

  it("rejects invalid input", async () => {
    const userId = await newUser();
    expect(await getTaggedTasks(userId, { tagId: "x" })).toEqual(invalid("tagId"));
    expect(await getTaggedTaskCount(userId, { tagId: "x" })).toEqual(invalid("tagId"));
    expect(await getTaggedTasks(userId, { tagId: uuidv7(), after: { id: "x" } })).toEqual(invalid("after"));
  });
});

/** The owner has a task with a tag. The other user reaches for both. */
function taskTagCase<Fn extends typeof addTagToTask>(): IsolationCase<Fn> {
  let ids = { id: "", tagId: "" };
  return {
    async seed(userId) {
      const { Secret } = await seedTasks(userId, await seedList(userId), ["Secret"]);
      ids = { id: Secret, tagId: await seedTag(userId, "private", Secret) };
      return { markers: [ids.id, ids.tagId] };
    },
    call: (fn, otherUserId) => fn(otherUserId, ids),
    snapshot: async (userId) => ({ rows: await rowsOf(userId), tags: await taskTagsOf(userId) }),
  };
}

describeIsolation(taskTagsService, { addTagToTask: taskTagCase(), removeTagFromTask: taskTagCase() });
