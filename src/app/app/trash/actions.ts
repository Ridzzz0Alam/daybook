"use server";

import type { ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import * as trash from "@/modules/trash/service/trash";
import type { SaveResult } from "../tasks/actions/save-result";

/*
 * What only the server can do, because nothing can bring it back. All other changes are made on the device (`sync/actions/`). The services
 * check the input. Unexpected errors are thrown, so `onRequestError` reports them.
 */

async function save(run: (userId: string) => Promise<ServiceResult>): Promise<SaveResult> {
  const { userId } = await requireSession();
  const result = await run(userId);
  return { status: result.ok ? "saved" : result.error };
}

export async function deleteTaskForGood(input: { id: string }): Promise<SaveResult> {
  return save((userId) => trash.deleteTaskForGood(userId, input));
}

export async function deleteListForGood(input: { id: string }): Promise<SaveResult> {
  return save((userId) => trash.deleteListForGood(userId, input));
}

export async function emptyTrash(): Promise<SaveResult> {
  return save((userId) => trash.emptyTrash(userId));
}
