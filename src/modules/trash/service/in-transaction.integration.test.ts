import { afterAll } from "vitest";
import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { db, deleteUsers, rowsOf, seedList, seedTasks } from "@/modules/tasks/service/test-data";
import { describeIsolation } from "@/test/tenancy";
import * as inTransaction from "./in-transaction";
import { listRowsOf } from "./test-data";

// What these functions do is tested through `src/modules/sync/service`, which is the only one that calls them.
afterAll(deleteUsers);

const moment = { hlc: "9", at: new Date() };

function trashCase<Fn>(call: (fn: Fn, tx: Db, otherUserId: string, ids: { listId: string; taskId: string }) => Promise<unknown>) {
  const ids = { listId: "", taskId: "" };
  const marker = `Secret ${uuidv7()}`;
  return {
    seed: async (userId: string) => {
      ids.listId = await seedList(userId);
      ids.taskId = (await seedTasks(userId, ids.listId, [marker]))[marker] ?? "";
      return { markers: [marker, ids.listId, ids.taskId] };
    },
    call: (fn: Fn, otherUserId: string) => db.transaction((tx) => call(fn, tx, otherUserId, ids)),
    snapshot: async (userId: string) => [await listRowsOf(userId), await rowsOf(userId)],
  };
}

describeIsolation(inTransaction, {
  setTaskTrashed: trashCase((fn, tx, userId, ids) => fn(tx, userId, ids.taskId, true, moment)),
  restoreMovedTask: trashCase((fn, tx, userId, ids) => fn(tx, userId, ids.taskId, moment)),
  setListTrashed: trashCase((fn, tx, userId, ids) => fn(tx, userId, ids.listId, true, moment)),
});
