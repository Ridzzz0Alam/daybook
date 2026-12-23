import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { invalidInput, type ServiceResult } from "@/lib/service-result";
import { INBOX_NAME } from "@/modules/lists/domain/lists";
import { getListNames, getTrashedLists } from "@/modules/lists/service/in-transaction";
import { countTasksDeletedWith, getTrashedTasks } from "@/modules/tasks/service/in-transaction";
import { mergePage, type TrashPage } from "../domain/trash";

export const TRASH_PAGE_SIZE = 50;

const pageSchema = z.object({
  after: z
    .object({
      // A `Date` from code on the server, or its JSON form from a browser.
      deletedAt: z.union([z.date(), z.iso.datetime().transform((text) => new Date(text))]),
      id: z.uuidv7(),
    })
    .optional(),
});

/** What the user deleted, most recently first. What went to the trash with something else is not an item of its own. */
export async function getTrash(userId: string, input: unknown): Promise<ServiceResult<TrashPage>> {
  const parsed = pageSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { after } = parsed.data;

  const db = getDb();
  const limit = TRASH_PAGE_SIZE + 1;
  const [lists, tasks] = await Promise.all([
    getTrashedLists(db, userId, after, limit),
    getTrashedTasks(db, userId, after, limit),
  ]);
  const { rows, next } = mergePage(
    lists.map((list) => ({ kind: "list" as const, ...list })),
    tasks.map((task) => ({ kind: "task" as const, ...task })),
    TRASH_PAGE_SIZE,
  );

  const listIds = new Set(rows.flatMap((row) => (row.kind === "task" ? [row.listId] : [])));
  const [names, counts] = await Promise.all([
    getListNames(db, userId, [...listIds]),
    countTasksDeletedWith(
      db,
      userId,
      rows.map((row) => row.id),
    ),
  ]);
  const items = rows.map((row) => {
    const { id, deletedAt } = row;
    const { all, subtasks } = counts.get(id) ?? { all: 0, subtasks: 0 };
    if (row.kind === "list") return { kind: row.kind, id, deletedAt, name: row.name, taskCount: all - subtasks };
    // A list that was deleted for good just now has left its tasks to the Inbox.
    const list = names.get(row.listId) ?? { name: INBOX_NAME, isDeleted: false };
    const isSubtask = row.parentId !== null;
    return {
      kind: row.kind,
      id,
      deletedAt,
      name: row.title,
      isSubtask,
      subtaskCount: isSubtask ? 0 : subtasks,
      listName: list.name,
      isListDeleted: list.isDeleted,
    };
  });
  return { ok: true, items, next };
}
