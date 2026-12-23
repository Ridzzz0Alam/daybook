import type { Db } from "@/lib/db/client";
import { findTag, lockTag } from "../db/queries";

/** Whether the user has this tag. */
export async function hasTag(db: Db, userId: string, tagId: string): Promise<boolean> {
  return (await findTag(db, userId, tagId)) !== undefined;
}

/** The same, and the tag stays until the transaction ends, so that a task can get it. */
export async function holdTag(tx: Db, userId: string, tagId: string): Promise<boolean> {
  return (await lockTag(tx, userId, tagId)) !== undefined;
}
