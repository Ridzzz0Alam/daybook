"use server";

import { refresh } from "next/cache";
import type { ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import type { ListedTask } from "@/modules/tasks/domain/tasks";
import * as trash from "@/modules/trash/service/trash";
import type { SaveResult } from "../tasks/actions/save-result";

type Input = { id: string };

/** The services check the input. Unexpected errors are thrown, so `onRequestError` reports them. */
async function save(run: (userId: string) => Promise<ServiceResult<{ task?: ListedTask }>>): Promise<SaveResult> {
  const { userId } = await requireSession();
  const result = await run(userId);
  return result.ok ? { status: "saved", task: result.task } : { status: result.error };
}

export async function deleteTask(input: Input): Promise<SaveResult> {
  return save((userId) => trash.deleteTask(userId, input));
}

/** Does not refresh: the page of this list may be open, and has to be left first. */
export async function deleteList(input: Input): Promise<SaveResult> {
  return save((userId) => trash.deleteList(userId, input));
}

export async function restoreTask(input: Input): Promise<SaveResult> {
  return save((userId) => trash.restoreTask(userId, input));
}

/** Refreshes, because the sidebar shows the list again. */
export async function restoreList(input: Input): Promise<SaveResult> {
  const result = await save((userId) => trash.restoreList(userId, input));
  refresh();
  return result;
}

export async function deleteTaskForGood(input: Input): Promise<SaveResult> {
  return save((userId) => trash.deleteTaskForGood(userId, input));
}

export async function deleteListForGood(input: Input): Promise<SaveResult> {
  return save((userId) => trash.deleteListForGood(userId, input));
}

export async function emptyTrash(): Promise<SaveResult> {
  return save((userId) => trash.emptyTrash(userId));
}
