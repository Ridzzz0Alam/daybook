import type { DeletionCursor } from "@/lib/db/deletion";

/** One thing the user deleted. What went with it is only counted. */
export type TrashItem =
  | { kind: "list"; id: string; name: string; deletedAt: Date; taskCount: number }
  | {
      kind: "task";
      id: string;
      name: string;
      deletedAt: Date;
      /** The task this is a subtask of, or `null`. */
      parentId: string | null;
      subtaskCount: number;
      /** Where it was. If that list is in the trash too, the task is restored to the Inbox. */
      listId: string;
      listName: string;
      isListDeleted: boolean;
    };

/** `next` is `null` on the last page. */
export type TrashPage = { items: TrashItem[]; next: DeletionCursor | null };

/** The order of the trash: the latest first, then id. */
export const compareDeleted = (a: DeletionCursor, b: DeletionCursor) =>
  b.deletedAt.getTime() - a.deletedAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * One page out of lists and tasks that are each in the order of the trash. Each has one more than fits on a page if there
 * are that many, so the first `size` of both together are the right ones.
 */
export function mergePage<List extends DeletionCursor, Task extends DeletionCursor>(
  lists: List[],
  tasks: Task[],
  size: number,
): { rows: (List | Task)[]; next: DeletionCursor | null } {
  const all: (List | Task)[] = [...lists, ...tasks].sort(compareDeleted);
  const rows = all.slice(0, size);
  const last = rows.at(-1);
  return { rows, next: all.length > size && last ? { deletedAt: last.deletedAt, id: last.id } : null };
}
