"use client";

import { useState } from "react";
import { describeRule } from "@/modules/recurrence/domain/rule-words";
import { ruleFrom } from "@/modules/tasks/domain/change-repeats";
import { shapeOf } from "@/modules/tasks/domain/repeats";
import { useDates } from "../dates/dates-provider";
import { RepeatIcon } from "../shell/icons";
import { focusRing, secondaryButton } from "../shell/styles";
import { knownRepeat } from "../tasks/repeat-state";
import type { StoredTask } from "../tasks/task-state";
import type { TaskChanges } from "../tasks/use-task-changes";
import { RepeatDialog } from "./repeat-dialog";
import { nextDatesText, ruleText } from "./repeat-text";
import { canRepeat } from "./use-repeat-dialog";

/**
 * What a task repeats by, in its details: a button that opens the Repeat dialog, the next dates and "Skip this one". Nothing
 * for a task that cannot repeat. `onSkip` takes care of the focus too. `onSplit` gets the new task if the later occurrences became one.
 */
export function RepeatField({
  task,
  changes,
  onSkip,
  onSplit,
}: {
  task: StoredTask;
  changes: TaskChanges;
  onSkip: () => void;
  onSplit: (newId: string) => void;
}) {
  const context = useDates();
  const [isChoosing, setChoosing] = useState(false);
  const repeat = knownRepeat(task);
  if (!canRepeat(task)) return null;

  const occurrence = { originalDate: task.occurrenceDate ?? "", dates: task };
  const shown = repeat && {
    rule: ruleFrom(repeat, occurrence, context.timeZone),
    startsOn: shapeOf(task)?.date ?? repeat.startsOn,
  };
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden="true" className="w-16 shrink-0 pt-3 text-sm text-ink-secondary lg:pt-2.5">
        Repeat
      </span>
      <div className="min-w-0 flex-1">
        {repeat === undefined ? (
          <>
            <p className="sr-only">Loading the repeat…</p>
            <div
              aria-hidden="true"
              className="h-11 animate-pulse rounded-lg bg-surface-active motion-reduce:animate-none lg:h-10"
            />
          </>
        ) : (
          <button
            type="button"
            aria-haspopup="dialog"
            aria-label={`Repeat, ${shown ? ruleText(shown) : "does not repeat"}`}
            onClick={() => setChoosing(true)}
            className={`flex min-h-11 w-full items-center gap-2 rounded-lg border border-border-control bg-surface-card px-3 py-2 text-left text-sm lg:min-h-10 ${shown ? "" : "text-ink-secondary"} ${focusRing}`}
          >
            {shown ? <RepeatIcon /> : null}
            <span className="min-w-0 break-words">{shown ? describeRule(shown) : "Does not repeat"}</span>
          </button>
        )}
        {repeat ? (
          <>
            <p suppressHydrationWarning className="mt-1 text-xs text-ink-secondary">
              {nextDatesText(repeat, occurrence, context)}
            </p>
            <button type="button" onClick={onSkip} className={`${secondaryButton} mt-2`}>
              Skip this one
            </button>
          </>
        ) : null}
      </div>
      {isChoosing ? (
        <RepeatDialog
          task={task}
          changes={changes}
          onClose={(newId) => {
            setChoosing(false);
            if (newId) onSplit(newId);
          }}
        />
      ) : null}
    </div>
  );
}
