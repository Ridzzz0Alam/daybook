"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { lastOccurrenceBefore } from "@/modules/tasks/domain/later-occurrences";
import { currentOf, seriesOf } from "@/modules/tasks/domain/repeats";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import { weekdayText } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import { Modal } from "../shell/modal";
import { secondaryButton } from "../shell/styles";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import type { StoredTask } from "../tasks/store/task-state";
import { ChoiceButton } from "./choice-button";

type End = { task: StoredTask; last: TaskDates };

/** Asks what should go away of a repeating task: one date, all from a later one on, or the task. */
export function DeleteDialog({
  task,
  changes,
  onSkip,
  onEnd,
  onDelete,
  onClose,
}: {
  task: StoredTask;
  changes: TaskChanges;
  onSkip: () => void;
  /** `now` is the later occurrence as it is now, and `last` the date before it. */
  onEnd: (now: StoredTask, last: TaskDates) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const context = useDates();
  const id = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  /** Where the repeat would end. `null` if it cannot end here, because this is the current date by now, or is gone. */
  const [end, setEnd] = useState<End | "loading" | "failed" | null>("loading");
  const [attempt, setAttempt] = useState(0);

  const load = useEffectEvent(() => changes.occurrenceNow(task));
  const showEnd = useEffectEvent((found: Awaited<ReturnType<typeof load>>) => {
    if (found === "failed") return setEnd("failed");
    if (found === "over" || !found.task.isLater) return setEnd(null);
    const from = { originalDate: found.task.occurrenceDate ?? "", dates: found.task };
    // The current one always stays, also if it was moved behind this one.
    const last =
      lastOccurrenceBefore(found.stored, from, context.timeZone) ?? currentOf(seriesOf(found.stored), context.timeZone);
    setEnd(last && { task: found.task, last: last.dates });
  });
  useEffect(() => {
    if (!task.isLater) return;
    let isGone = false;
    void load().then((found) => {
      if (!isGone) showEnd(found);
    });
    return () => {
      isGone = true;
    };
  }, [task.isLater, attempt]);

  function endHere() {
    if (end === "failed") {
      setEnd("loading");
      setAttempt(attempt + 1);
    } else if (end && end !== "loading") onEnd(end.task, end.last);
  }
  return (
    <Modal
      labelledBy={`${id}-title`}
      describedBy={`${id}-text`}
      initialFocus={cancel}
      onClose={onClose}
      className="max-h-[calc(100dvh-1rem)] w-[min(calc(100vw-2rem),22rem)] max-w-none overflow-y-auto p-4"
    >
      <div className="space-y-3">
        <h2 id={`${id}-title`} className="text-base font-semibold break-words">
          Delete “{task.title}”?
        </h2>
        <ChoiceButton
          id={`${id}-skip`}
          label="Skip this one"
          note={`Only ${weekdayText(task, context)} goes away.`}
          onClick={onSkip}
        />
        {task.isLater && end ? (
          <ChoiceButton
            id={`${id}-end`}
            label="End before this one"
            note={
              end === "loading"
                ? "Loading…"
                : end === "failed"
                  ? "Could not load the repeat. Please try again."
                  : `The last one is ${weekdayText(end.last, context)}.`
            }
            isWrong={end === "failed"}
            busy={end === "loading"}
            onClick={endHere}
          />
        ) : null}
        <ChoiceButton
          id={`${id}-delete`}
          label="Delete the task"
          note="Every open date goes to the Trash."
          isDanger
          onClick={onDelete}
        />
        <p id={`${id}-text`} className="text-sm text-ink-secondary">
          Completed ones stay.
        </p>
        <div className="flex justify-end border-t border-border-hairline pt-4">
          <button ref={cancel} type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
