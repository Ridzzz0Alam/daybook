"use server";

import { refresh } from "next/cache";
import { requireSession } from "@/modules/auth/service/session";
import { createTag, deleteTag, renameTag, type TagResult } from "@/modules/tags/service/tags";
import type { ChangeResult } from "../lists/change-result";

/**
 * The services check the input. A refused name refreshes too, unless it is invalid: the browser then does not know about
 * a change from another tab. Unexpected errors are thrown, so `onRequestError` reports them.
 */
async function change(run: (userId: string) => Promise<TagResult>): Promise<ChangeResult> {
  const { userId } = await requireSession();
  const result = await run(userId);
  if (!result.ok && result.error === "invalid") return "invalid";
  refresh();
  return result.ok ? "saved" : result.error;
}

export async function addTag(input: { id: string; name: string }): Promise<ChangeResult> {
  return change((userId) => createTag(userId, input));
}

export async function changeTagName(input: { id: string; name: string }): Promise<ChangeResult> {
  return change((userId) => renameTag(userId, input));
}

/** Does not refresh: the page of the tag has to be left first. */
export async function removeTag(input: { id: string }): Promise<ChangeResult> {
  const { userId } = await requireSession();
  const result = await deleteTag(userId, input);
  return result.ok ? "saved" : result.error;
}
