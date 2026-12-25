import { isRepeating } from "@/modules/tasks/domain/tasks";
import { RepeatIcon } from "../shell/icons";
import type { StoredTask } from "../tasks/store/task-state";

/** Says that a task repeats, directly after its date. A completed occurrence does not. */
export function RepeatMark({ task }: { task: StoredTask }) {
  if (!isRepeating(task)) return null;
  return (
    <>
      <RepeatIcon className="size-3.5 text-ink-secondary" />
      <span className="sr-only">Repeating</span>
    </>
  );
}
