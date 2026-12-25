import { afterAll } from "vitest";
import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { listColumns } from "@/modules/lists/db/schema";
import { describeIsolation } from "@/test/tenancy";
import { tasks } from "../db/schema";
import * as inTransaction from "./in-transaction";
import { db, deleteUsers, rowsOf, seedList, seedTasks } from "./test-data";

// What these functions do is tested through the `trash` module, which is the only one that calls them.
afterAll(deleteUsers);

type Ids = { listId: string; taskId: string; subtaskId: string };

/** The owner has a task and a subtask in one list. In the trash, they went there with the task or with the list. */
function taskCase<Fn>(
  deletedWith: "task" | "list" | null,
  call: (fn: Fn, tx: Db, otherUserId: string, ids: Ids) => Promise<unknown>,
) {
  const ids = { listId: "", taskId: uuidv7(), subtaskId: uuidv7() };
  const marker = `Secret ${ids.taskId}`;
  return {
    seed: async (userId: string) => {
      ids.listId = await seedList(userId);
      const deletionId = deletedWith && (deletedWith === "task" ? ids.taskId : ids.listId);
      const row = { userId, listId: ids.listId, title: marker, position: "a0", deletedAt: deletedWith && new Date() };
      await db.insert(tasks).values([
        { ...row, id: ids.taskId, deletionId },
        // Deleted by itself, so that the functions which look for such subtasks would find it.
        { ...row, id: ids.subtaskId, parentId: ids.taskId, deletionId: deletedWith && ids.subtaskId },
      ]);
      return { markers: [ids.taskId, ids.subtaskId, marker] };
    },
    call: (fn: Fn, otherUserId: string) => db.transaction((tx) => call(fn, tx, otherUserId, ids)),
    snapshot: rowsOf,
  };
}

/** The owner has a task in a column. */
function columnCase<Fn>(call: (fn: Fn, tx: Db, otherUserId: string, ids: { listId: string; columnId: string }) => Promise<unknown>) {
  const ids = { listId: "", columnId: uuidv7() };
  return {
    seed: async (userId: string) => {
      ids.listId = await seedList(userId);
      await db.insert(listColumns).values({ id: ids.columnId, listId: ids.listId, userId, name: "Secret", position: "a0" });
      await seedTasks(userId, ids.listId, ["Secret"], { columnId: ids.columnId });
      return { markers: [ids.listId, ids.columnId, "Secret"] };
    },
    call: (fn: Fn, otherUserId: string) => db.transaction((tx) => call(fn, tx, otherUserId, ids)),
    snapshot: rowsOf,
  };
}

const now = new Date();
describeIsolation(inTransaction, {
  getTaskPlace: taskCase(null, (fn, tx, userId, ids) => fn(tx, userId, ids.taskId)),
  getListedTask: taskCase(null, (fn, tx, userId, ids) => fn(tx, userId, ids.taskId)),
  moveTaskToTrash: taskCase(null, (fn, tx, userId, ids) => fn(tx, userId, ids.taskId, now)),
  moveListTasksToTrash: taskCase(null, (fn, tx, userId, ids) => fn(tx, userId, ids.listId, now)),
  splitFromTrash: taskCase("list", (fn, tx, userId, ids) => fn(tx, userId, ids.taskId, ids.listId)),
  stampTrashedWith: taskCase("list", (fn, tx, userId, ids) => fn(tx, userId, ids.listId, "9")),
  deleteColumnOf: columnCase((fn, tx, userId, ids) => fn(tx, userId, ids.listId, ids.columnId)),
  restoreTaskInto: taskCase("task", (fn, tx, userId, ids) => fn(tx, userId, ids.taskId, ids.listId)),
  restoreListTasks: taskCase("list", (fn, tx, userId, ids) => fn(tx, userId, ids.listId)),
  deleteTrashedTask: taskCase("task", (fn, tx, userId, ids) => fn(tx, userId, ids.taskId, ids.listId)),
  deleteTrashedListTasks: taskCase("list", async (fn, tx, userId, ids) =>
    fn(tx, userId, ids.listId, await seedList(userId)),
  ),
  deleteTrashedTasks: taskCase("task", (fn, tx, userId) => fn(tx, userId)),
  getTrashedTasks: taskCase("task", (fn, tx, userId) => fn(tx, userId, undefined, 10)),
  countTasksDeletedWith: taskCase("task", async (fn, tx, userId, ids) => [...(await fn(tx, userId, [ids.taskId]))]),
});
