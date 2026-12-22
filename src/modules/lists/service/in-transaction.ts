import type { Db } from "@/lib/db/client";
import { findLiveListIds, lockLiveLists } from "../db/queries";

/** Whether the user has this list, outside the trash. The Inbox counts. */
export async function hasList(db: Db, userId: string, listId: string): Promise<boolean> {
  return (await findLiveListIds(db, userId, [listId])).length > 0;
}

/**
 * Makes changes to the order of these lists' tasks take turns until the transaction ends (ADR 0010). False if one of
 * them is not there. A transaction calls this once, with every list it needs: that is what rules out deadlocks.
 */
export async function lockLists(tx: Db, userId: string, listIds: string[]): Promise<boolean> {
  const ids = [...new Set(listIds)];
  return (await lockLiveLists(tx, userId, ids)).length === ids.length;
}
