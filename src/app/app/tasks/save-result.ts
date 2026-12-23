import type { ListedTask } from "@/modules/tasks/domain/tasks";

/**
 * What a server action answers. `position` is there when the change gave the task a new place, and `task` when it came
 * back from the trash.
 */
export type SaveResult =
  | { status: "saved"; position?: string; task?: ListedTask }
  | { status: "invalid" | "not_found" | "duplicate" };
