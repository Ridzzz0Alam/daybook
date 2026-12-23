import { and, asc, desc, eq, gt, inArray, isNotNull, lt, lte, or } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import type { DeletionCursor } from "@/lib/db/deletion";
import { lists } from "./schema";

/** A list, in the trash or not. */
export type AnyList = { id: string; isInbox: boolean; deletionId: string | null };

const anyListFields = { id: lists.id, isInbox: lists.isInbox, deletionId: lists.deletionId };

/** Locks one list, in the trash or not, and the Inbox. In id order, like every lock on list rows. */
export async function lockAnyListAndInbox(tx: Db, userId: string, id: string): Promise<AnyList[]> {
  return tx
    .select(anyListFields)
    .from(lists)
    .where(and(eq(lists.userId, userId), or(eq(lists.id, id), eq(lists.isInbox, true))))
    .orderBy(asc(lists.id))
    .for("no key update");
}

/** Locks all lists of a user, those in the trash too. */
export async function lockAllLists(tx: Db, userId: string): Promise<void> {
  await tx
    .select({ id: lists.id })
    .from(lists)
    .where(eq(lists.userId, userId))
    .orderBy(asc(lists.id))
    .for("no key update");
}

/** With a date, moves a list to the trash; with `null`, takes it out. It keeps its place among the lists. */
export async function setListDeleted(tx: Db, userId: string, id: string, deletedAt: Date | null): Promise<void> {
  await tx
    .update(lists)
    .set({ deletedAt, deletionId: deletedAt && id })
    .where(and(eq(lists.userId, userId), eq(lists.id, id), eq(lists.isInbox, false)));
}

/** Its board columns go with it. Its tasks do not: any that is left makes this fail. */
export async function deleteTrashedListRow(tx: Db, userId: string, id: string): Promise<void> {
  await tx.delete(lists).where(and(eq(lists.userId, userId), eq(lists.id, id), isNotNull(lists.deletedAt)));
}

export async function deleteTrashedListRows(tx: Db, userId: string): Promise<void> {
  await tx.delete(lists).where(and(eq(lists.userId, userId), isNotNull(lists.deletedAt)));
}

/** Most recently deleted first. */
export async function findTrashedLists(db: Db, userId: string, after: DeletionCursor | undefined, limit: number) {
  // The first condition is implied by the second, and lets Postgres start in the middle of the index.
  const rest =
    after &&
    and(lte(lists.deletedAt, after.deletedAt), or(lt(lists.deletedAt, after.deletedAt), gt(lists.id, after.id)));
  return db
    .select({ id: lists.id, name: lists.name, deletedAt: lists.deletedAt })
    .from(lists)
    .where(and(eq(lists.userId, userId), eq(lists.deletionId, lists.id), rest))
    .orderBy(desc(lists.deletedAt), asc(lists.id))
    .limit(limit);
}

export async function findListNames(db: Db, userId: string, ids: string[]) {
  return db
    .select({ id: lists.id, name: lists.name, deletionId: lists.deletionId })
    .from(lists)
    .where(and(eq(lists.userId, userId), inArray(lists.id, ids)));
}
