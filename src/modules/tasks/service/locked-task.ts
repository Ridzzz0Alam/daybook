import { type Db, getDb } from "@/lib/db/client";
import { notFound, type ServiceFailure } from "@/lib/service-result";
import { lockLists } from "@/modules/lists/service/in-transaction";
import { findTask } from "../db/queries";
import type { Task } from "../domain/tasks";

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
