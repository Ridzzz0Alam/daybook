"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { hasDates, type TaskDates } from "@/modules/tasks/domain/schedule";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import { ChangeQuestion } from "../repeats/change-question";
import { isLastOne } from "../repeats/new-day";
import { useAnnounce } from "../shell/app-shell";
import { Modal } from "../shell/modal";
import type { OpenOccurrence, SavedRule } from "../tasks/actions/use-repeat-changes";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import type { StoredTask } from "../tasks/store/task-state";
import { DateForm, type SaveOutcome } from "./date-form";
import { dueText } from "./date-text";
import { useDates } from "./dates-provider";
import { draftOf } from "./draft";
import { shortTextOf } from "./typed-date";

/**
 * The dialog that sets, changes and removes the dates of a task. Nothing is saved before "Save". For a repeating task, that
 * leads to a question first: which dates should change. `onSplit` gets the new task if the later occurrences became one.
 */
export function DatePicker({
  task,
  changes,
  onClose,
  onSplit,
}: {
  task: StoredTask;
  changes: TaskChanges;
  onClose: () => void;
  onSplit?: (newId: string) => void;
}) {
  const context = useDates();
  const { timeZone } = context;
  const announce = useAnnounce();
  const titleId = useId();
  const firstFocus = useRef<HTMLButtonElement>(null);
  /** The task as it was. While the new dates are being saved, `task` has them already. */
  const [saved] = useState(task);
  const [draft, setDraft] = useState(() => draftOf(saved, timeZone));
  const [question, setQuestion] = useState<{ occurrence: OpenOccurrence; dates: TaskDates } | null>(null);

  function handleSaved({ message, newId }: SavedRule) {
    if (newId) onSplit?.(newId);
    announce(message);
  }

  async function saveDates(dates: TaskDates, rule: RepeatRule | null, showError: (message: string) => boolean): Promise<SaveOutcome> {
    if (isRepeating(saved)) return askWhich(dates, showError);
    const outcome = await changes.setDates(saved, dates, rule, showError);
    if (outcome === "failed") return "failed";
    const due = rule ? shortTextOf(dates, rule, context) : dueText({ ...dates, completedAt: saved.completedAt }, context)?.text;
    if (outcome === "saved" && due) announce(`Due date of “${saved.title}”: ${due}.`);
    return "closed";
  }

  async function askWhich(dates: TaskDates, showError: (message: string) => boolean): Promise<SaveOutcome> {
    const occurrence = await changes.occurrenceNow(saved);
    if (typeof occurrence === "string") {
      showError(occurrence === "over" ? DATE_OVER_MESSAGE : "Could not load the repeat. Please try again.");
      return "failed";
    }
    const from = { originalDate: occurrence.task.occurrenceDate ?? "", dates: occurrence.task };
    if (!isLastOne(occurrence.stored, from, timeZone)) {
      setQuestion({ occurrence, dates });
      return "next";
    }
    const outcome = await changes.moveOne(occurrence.task, dates, showError);
    if (outcome.status === "saved") handleSaved(outcome);
    return outcome.status === "failed" ? "failed" : "closed";
  }

  return (
    <Modal
      labelledBy={titleId}
      initialFocus={firstFocus}
      onClose={onClose}
      className="max-h-[calc(100dvh-1rem)] w-[min(calc(100vw-2rem),22rem)] max-w-none overflow-y-auto p-4"
    >
      {question ? (
        <ChangeQuestion
          titleId={titleId}
          {...question}
          changes={changes}
          onSaved={handleSaved}
          onBack={() => {
            flushSync(() => setQuestion(null));
            firstFocus.current?.focus();
          }}
          onClose={onClose}
        />
      ) : (
        <DateForm
          titleId={titleId}
          firstFocus={firstFocus}
          saved={saved}
          draft={draft}
          onDraft={setDraft}
          onSave={saveDates}
          // Removing the date of a later occurrence would remove it from the whole task.
          onRemove={
            hasDates(saved) && !saved.isLater
              ? () => {
                  onClose();
                  void changes.removeDates(saved);
                }
              : undefined
          }
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

const DATE_OVER_MESSAGE = "That date is no longer open. Nothing was saved.";
