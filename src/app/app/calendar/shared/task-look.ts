import type { Priority } from "@/modules/tasks/domain/tasks";

const priorityLooks: Record<Priority, string> = {
  0: "border-date-today-ink bg-priority-low-bg",
  1: "border-priority-low-ink bg-priority-low-bg",
  2: "border-priority-med-ink bg-priority-med-bg",
  3: "border-priority-high-ink bg-priority-high-bg",
};

/** The colours of a task that is a block in a month or in the hours of a day. */
export function taskLook(task: { completedAt: Date | null; priority: Priority }, isLate: boolean): string {
  if (task.completedAt) return "border border-border-hairline bg-surface-hover text-ink-secondary";
  if (isLate) return "border-l-2 border-danger-border bg-danger-bg text-danger-ink";
  return `border-l-2 text-ink-primary ${priorityLooks[task.priority]}`;
}
