import type { ListedTask } from "@/modules/tasks/domain/tasks";

/**
 * What a server action answers. `position` is there when the change gave the task a new place, and `task` when it came
 * back from the trash, or when an occurrence of it was completed, skipped or changed. `made` is a task that the change
 * made: the completed occurrence, or `null` if there was no need for one. `out_of_date` is for an "Undo" that no longer applies, and for dates that follow from a repeat.
 */
export type SaveResult =
  | { status: "saved"; position?: string; task?: ListedTask; made?: ListedTask | null }
  | { status: "invalid" | "not_found" | "duplicate" | "out_of_date" };
