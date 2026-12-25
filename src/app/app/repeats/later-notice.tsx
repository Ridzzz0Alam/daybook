"use client";

import { weekdayText } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import { secondaryButton } from "../shell/styles";
import type { StoredTask } from "../tasks/store/task-state";

/**
 * On top of the detail of a later occurrence. `task` is the current one. `isGone` says that the later one is completed,
 * skipped or not in the rule any more.
 */
export function LaterNotice({ task, isGone, onOpen }: { task: StoredTask; isGone: boolean; onOpen: () => void }) {
  const context = useDates();
  return (
    <div className="mb-4 rounded-lg bg-priority-low-bg px-3 py-2 text-sm text-priority-low-ink">
      {isGone ? (
        <p role="alert">This date is no longer there.</p>
      ) : (
        <p>
          A later date of a repeating task.{" "}
          <span suppressHydrationWarning>The current one is due {weekdayText(task, context)}.</span>
        </p>
      )}
      <button type="button" onClick={onOpen} className={`${secondaryButton} mt-2 text-ink-primary`}>
        Open the current one
      </button>
    </div>
  );
}
