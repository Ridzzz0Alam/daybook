import { and, asc, DrizzleQueryError, eq, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import type { Tag } from "../domain/tags";
import { tags } from "./schema";

const tagFields = { id: tags.id, name: tags.name };

const ownTag = (userId: string, id: string) => and(eq(tags.userId, userId), eq(tags.id, id));

/** By name, ignoring case. */
export async function findTags(db: Db, userId: string): Promise<Tag[]> {
  return db
    .select(tagFields)
    .from(tags)
    .where(eq(tags.userId, userId))
    .orderBy(asc(sql`lower(${tags.name})`), asc(tags.id));
}

export async function findTag(db: Db, userId: string, id: string): Promise<Tag | undefined> {
  const [row] = await db.select(tagFields).from(tags).where(ownTag(userId, id));
  return row;
}

/** Finds a tag and keeps it from being deleted until the transaction ends. Others can do the same meanwhile. */
export async function lockTag(tx: Db, userId: string, id: string): Promise<Tag | undefined> {
  const [row] = await tx.select(tagFields).from(tags).where(ownTag(userId, id)).for("key share");
  return row;
}

/** Whether the user has a tag with this name, as the unique index sees it: ignoring case. */
export async function isNameTaken(db: Db, userId: string, name: string): Promise<boolean> {
  const rows = await db
    .select({ id: tags.id })
    .from(tags)
    .where(and(eq(tags.userId, userId), sql`lower(${tags.name}) = lower(${name})`));
  return rows.length > 0;
}

/** Returns nothing if the id is taken, by this user or another, or if this user has a tag with that name. */
export async function insertTag(db: Db, userId: string, tag: Tag): Promise<Tag | undefined> {
  const [row] = await db
    .insert(tags)
    .values({ ...tag, userId })
    .onConflictDoNothing()
    .returning(tagFields);
  return row;
}

const isNameClash = (error: unknown) =>
  error instanceof DrizzleQueryError &&
  error.cause !== undefined &&
  "constraint" in error.cause &&
  error.cause.constraint === "tags_user_id_lower_name_key";

/** The unique index decides about the name, so two changes at the same time cannot both get it. */
export async function updateTagName(
  db: Db,
  userId: string,
  { id, name }: Tag,
): Promise<"saved" | "not_found" | "duplicate"> {
  try {
    const rows = await db.update(tags).set({ name }).where(ownTag(userId, id)).returning({ id: tags.id });
    return rows.length > 0 ? "saved" : "not_found";
  } catch (error) {
    if (isNameClash(error)) return "duplicate";
    throw error;
  }
}

/** Its rows in `task_tags` go with it, by foreign key. */
export async function deleteTagRow(db: Db, userId: string, id: string): Promise<boolean> {
  const rows = await db.delete(tags).where(ownTag(userId, id)).returning({ id: tags.id });
  return rows.length > 0;
}
