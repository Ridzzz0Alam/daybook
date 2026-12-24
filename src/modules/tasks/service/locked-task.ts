import { type Db, getDb } from "@/lib/db/client";
import { notFound, type ServiceFailure } from "@/lib/service-result";
import { lockLists } from "@/modules/lists/service/in-transaction";
import { findListedTask, findTask } from "../db/queries";
import type { ListedTask, Task } from "../domain/tasks";

/** For the answer of a change: the task as a list shows it. */
export async function readListed(tx: Db, userId: string, id: string): Promise<ListedTask> {
  const task = await findListedTask(tx, userId, id);
  if (!task) throw new Error("A task is missing right after changing it");
  return task;
}

/**
 * Runs `work` in a transaction that has locked the task's list, and `alsoLock`. Which list that is, is only certain
 * under its lock. If the task moved to another list in between, this starts again: locking one more list now could be
 * out of id order, and so could deadlock.
 */
export async function withLockedTask<Result extends { ok: boolean }>(
  userId: string,
  taskId: string,
  work: (tx: Db, task: Task) => Promise<Result>,
  alsoLock: string[] = [],
): Promise<Result | ServiceFailure> {
  const db = getDb();
  for (;;) {
    const seen = await findTask(db, userId, taskId);
    if (!seen) return notFound;
    const result = await db.transaction(async (tx) => {
      const locked = await lockLists(tx, userId, [seen.listId, ...alsoLock]);
      const task = await findTask(tx, userId, taskId);
      if (task && task.listId !== seen.listId) return "moved";
      return locked && task ? work(tx, task) : notFound;
    });
    if (result !== "moved") return result;
  }
}
