import { z } from "zod";
import { getDb } from "@/lib/db/client";
import type { ServiceContext } from "@/lib/service-context";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import { deleteTagRow, findTag, findTags, insertTag, isNameTaken, updateTagName } from "../db/queries";
import { type Tag, tagNameSchema } from "../domain/tags";

const tagSchema = z.object({ id: z.uuidv7(), name: tagNameSchema });
const idSchema = z.object({ id: z.uuidv7() });

/** `duplicate`: the user has another tag with that name, ignoring case. */
export type TagResult<Data extends object = object> = ServiceResult<Data> | { ok: false; error: "duplicate" };

const duplicate = { ok: false, error: "duplicate" } as const;

/** Every tag of the user, by name. */
export async function getTags(userId: string): Promise<Tag[]> {
  return findTags(getDb(), userId);
}

/** The id comes from the client, so sending the same request twice adds one tag. */
export async function createTag(userId: string, input: unknown): Promise<TagResult<{ tag: Tag }>> {
  const parsed = tagSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, name } = parsed.data;

  const db = getDb();
  const tag = (await insertTag(db, userId, { id, name })) ?? (await findTag(db, userId, id));
  if (tag) return { ok: true, tag };
  return (await isNameTaken(db, userId, name)) ? duplicate : notFound;
}

export async function renameTag(userId: string, input: unknown): Promise<TagResult> {
  const parsed = tagSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const outcome = await updateTagName(getDb(), userId, parsed.data);
  if (outcome === "duplicate") return duplicate;
  return outcome === "saved" ? { ok: true } : notFound;
}

/** Deletes a tag for good, and takes it off its tasks. Nothing else about them changes. */
export async function deleteTag(
  userId: string,
  input: unknown,
  { db = getDb() }: ServiceContext = {},
): Promise<ServiceResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  return (await deleteTagRow(db, userId, parsed.data.id)) ? { ok: true } : notFound;
}
