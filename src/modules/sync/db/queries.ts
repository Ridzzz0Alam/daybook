import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import type { Position } from "../domain/cursor";
import type { Clocks } from "../domain/merge";
import type { SyncedEntity } from "../domain/protocol";
import { noteVersions, syncChanges, syncCounters, syncMutations } from "./schema";

/**
 * Makes the pushes of one user take turns until the transaction ends. Nothing else takes this lock, and a push takes it before any
 * other, so it cannot be part of a deadlock.
 */
export async function lockPushes(tx: Db, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`sync:${userId}`}, 0))`);
}

export async function findCounter(db: Db, userId: string): Promise<{ last: number; latestHlc: string | null }> {
  const [row] = await db
    .select({ last: syncCounters.last, latestHlc: syncCounters.latestHlc })
    .from(syncCounters)
    .where(eq(syncCounters.userId, userId));
  return row ?? { last: 0, latestHlc: null };
}

/** Locks the counter of the user, so it must be the last thing that a transaction does. */
export async function saveLatestHlc(tx: Db, userId: string, latestHlc: string): Promise<void> {
  await tx
    .insert(syncCounters)
    .values({ userId, latestHlc })
    .onConflictDoUpdate({ target: syncCounters.userId, set: { latestHlc } });
}

/** Up to `limit` rows that changed after this position, or all from the start, in order. */
export async function findChanges(db: Db, userId: string, after: Position | null, limit: number) {
  const { seq, entity, id } = syncChanges;
  const rest = after && sql`(${seq}, ${entity}, ${id}) > (${after.seq}, ${after.entity}, ${after.id}::uuid)`;
  return db
    .select({ seq: sql<number>`${seq}`.mapWith(Number), entity, id })
    .from(syncChanges)
    .where(and(eq(syncChanges.userId, userId), isNotNull(seq), rest ?? undefined))
    .orderBy(asc(seq), asc(entity), asc(id))
    .limit(limit);
}

/** Whether there ever was a thing with this id. */
export async function wasThere(db: Db, userId: string, entity: SyncedEntity, id: string): Promise<boolean> {
  const rows = await db
    .select({ id: syncChanges.id })
    .from(syncChanges)
    .where(and(eq(syncChanges.userId, userId), eq(syncChanges.entity, entity), eq(syncChanges.id, id)));
  return rows.length > 0;
}

type Mutation = Omit<typeof syncMutations.$inferInsert, "userId" | "createdAt">;

export async function findMutation(tx: Db, userId: string, id: string) {
  const [row] = await tx
    .select({ status: syncMutations.status, code: syncMutations.code, mergedInto: syncMutations.mergedInto })
    .from(syncMutations)
    .where(and(eq(syncMutations.userId, userId), eq(syncMutations.id, id)));
  return row;
}

export async function insertMutation(tx: Db, userId: string, mutation: Mutation): Promise<void> {
  await tx.insert(syncMutations).values({ ...mutation, userId });
}

/** By id: which tag each of these became, for those that did. */
export async function findMergedTags(tx: Db, userId: string, ids: string[]): Promise<Map<string, string>> {
  const rows = await tx
    .select({ from: syncMutations.mergedFrom, into: syncMutations.mergedInto })
    .from(syncMutations)
    .where(and(eq(syncMutations.userId, userId), isNotNull(syncMutations.mergedFrom), inArray(syncMutations.mergedFrom, ids)));
  return new Map(rows.flatMap(({ from, into }) => (from && into ? [[from, into]] : [])));
}

const ownVersion = (userId: string, id: string) => and(eq(noteVersions.userId, userId), eq(noteVersions.id, id));

export async function insertNoteVersion(
  tx: Db,
  userId: string,
  version: { id: string; taskId: string; text: string; hlc: string | null },
): Promise<void> {
  await tx.insert(noteVersions).values({ ...version, userId });
}

export async function lockNoteVersion(tx: Db, userId: string, id: string): Promise<Clocks | undefined> {
  const [row] = await tx
    .select({ clocks: noteVersions.fieldClocks })
    .from(noteVersions)
    .where(ownVersion(userId, id))
    .for("no key update");
  return row?.clocks;
}

export async function updateNoteVersion(
  tx: Db,
  userId: string,
  id: string,
  change: { dismissed?: boolean; fieldClocks: Clocks },
): Promise<void> {
  await tx.update(noteVersions).set(change).where(ownVersion(userId, id));
}

export async function readNoteVersions(db: Db, userId: string, ids: string[]) {
  return db.select().from(noteVersions).where(and(eq(noteVersions.userId, userId), inArray(noteVersions.id, ids)));
}
