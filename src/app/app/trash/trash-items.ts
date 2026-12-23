import type { TrashItem } from "@/modules/trash/domain/trash";
import { INBOX_NAME } from "@/modules/lists/domain/lists";

type Task = Extract<TrashItem, { kind: "task" }>;

/** The items without one that was restored or deleted for good, and with what that changed for the others. */
export function withoutItem(items: TrashItem[], gone: TrashItem, how: "restored" | "deleted"): TrashItem[] {
  const follow = (task: Task): Task => {
    if (gone.kind === "list") {
      if (task.listId !== gone.id) return task;
      // Tasks of a list that was deleted for good are in the Inbox now, those deleted before their task as tasks.
      return how === "restored"
        ? { ...task, isListDeleted: false }
        : { ...task, isListDeleted: false, listName: INBOX_NAME };
    }
    if (task.parentId !== gone.id) return task;
    if (how === "deleted") return { ...task, parentId: null };
    return gone.isListDeleted ? { ...task, isListDeleted: false, listName: INBOX_NAME } : task;
  };
  return items.filter((item) => item.id !== gone.id).map((item) => (item.kind === "task" ? follow(item) : item));
}

const counted = (count: number, one: string) => `Includes ${count} ${one}${count === 1 ? "" : "s"}`;

const dayFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium" });

/** "today", "yesterday" or a date, on the clock of the browser. */
export function dayOf(date: Date, now: Date): string {
  const days = [0, 1].map((back) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - back).toDateString());
  const index = days.indexOf(date.toDateString());
  return ["today", "yesterday"][index] ?? dayFormat.format(date);
}

/** The line under an item's name. */
export function describeItem(item: TrashItem, now: Date): string {
  const parts = [`Deleted ${dayOf(item.deletedAt, now)}`];
  if (item.kind === "list") {
    if (item.taskCount > 0) parts.push(counted(item.taskCount, "task"));
  } else {
    parts.push(item.isListDeleted ? "Will restore to Inbox" : item.listName);
    if (item.subtaskCount > 0) parts.push(counted(item.subtaskCount, "subtask"));
  }
  return parts.join(" · ");
}
