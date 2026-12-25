import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { tags } from "./schema";

type Clocks = Readonly<Record<string, string>>;

const own = (userId: string, id: string) => and(eq(tags.userId, userId), eq(tags.id, id));

export async function lockTagClocks(tx: Db, userId: string, id: string): Promise<Clocks | undefined> {
  const [row] = await tx.select({ clocks: tags.fieldClocks }).from(tags).where(own(userId, id)).for("no key update");
  return row?.clocks;
}

export async function saveTagClocks(tx: Db, userId: string, id: string, fieldClocks: Clocks): Promise<void> {
  await tx.update(tags).set({ fieldClocks }).where(own(userId, id));
}

/** The tag that has this name, as the unique index sees it: ignoring case. */
export async function findTagIdByName(db: Db, userId: string, name: string): Promise<string | undefined> {
  const [row] = await db
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.userId, userId), sql`lower(${tags.name}) = lower(${name})`));
  return row?.id;
}

export async function readTags(db: Db, userId: string, ids: string[]) {
  return db.select().from(tags).where(and(eq(tags.userId, userId), inArray(tags.id, ids)));
}
