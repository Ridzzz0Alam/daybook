"use server";

import { refresh } from "next/cache";
import type { MoveTarget } from "@/lib/db/ordering";
import type { ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import { createFolder, deleteFolder, moveFolder, renameFolder } from "@/modules/lists/service/folders";
import { createList, moveList, renameList } from "@/modules/lists/service/lists";
import type { ChangeResult } from "./change-result";

/**
 * The services check the input: a browser can send anything, whatever the types here say. `not_found` refreshes too,
 * because the sidebar then shows something that is gone. Unexpected errors are thrown, so `onRequestError` reports them.
 */
async function change(run: (userId: string) => Promise<ServiceResult>): Promise<ChangeResult> {
  const { userId } = await requireSession();
  const result = await run(userId);
  if (!result.ok && result.error === "invalid") return "invalid";
  refresh();
  return result.ok ? "saved" : "not_found";
}

export async function addList(input: { id: string; name: string; folderId: string | null }): Promise<ChangeResult> {
  return change((userId) => createList(userId, input));
}

export async function changeListName(input: { id: string; name: string }): Promise<ChangeResult> {
  return change((userId) => renameList(userId, input));
}

export async function changeListPlace(input: {
  id: string;
  folderId: string | null;
  target: MoveTarget;
}): Promise<ChangeResult> {
  return change((userId) => moveList(userId, input));
}

export async function addFolder(input: { id: string; name: string }): Promise<ChangeResult> {
  return change((userId) => createFolder(userId, input));
}

export async function changeFolderName(input: { id: string; name: string }): Promise<ChangeResult> {
  return change((userId) => renameFolder(userId, input));
}

export async function changeFolderPlace(input: { id: string; target: MoveTarget }): Promise<ChangeResult> {
  return change((userId) => moveFolder(userId, input));
}

export async function removeFolder(input: { id: string }): Promise<ChangeResult> {
  return change((userId) => deleteFolder(userId, input));
}
