"use client";

import { type ReactNode, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { LocalDate } from "@/lib/dates/local-date";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import { useDates } from "../../dates/dates-provider";
import { ChangeQuestion } from "../../repeats/change-question";
import { isLastOne } from "../../repeats/new-day";
import { useAnnounce } from "../../shell/app-shell";
import { Modal } from "../../shell/modal";
import { DATES_ERROR_MESSAGE, type OpenOccurrence, type SavedRule } from "../../tasks/actions/use-repeat-changes";
import { notMovedMessage, type TaskChanges } from "../../tasks/actions/use-task-changes";
import { rowKey } from "../../tasks/store/repeat-state";
import type { StoredTask } from "../../tasks/store/task-state";
import { isSameTime } from "./move";
import { useTasks } from "../../tasks/store/tasks-provider";

/** A repeating task that stays where it was let go until it is known which of its dates move. */
export type Held = { key: string; dates: TaskDates };

export const withHeld = (tasks: StoredTask[], held: Held | null): StoredTask[] =>
  held ? tasks.map((task) => (rowKey(task) === held.key ? { ...task, ...held.dates } : task)) : tasks;

/**
 * What happens when a dragged task is let go. An ordinary one is saved. For a repeating one, that leads to a question first.
 * `onHold` shows that one in its new place until then. `onFocus` moves the focus to a row by its `key`, or to any row of a
 * task, on the day where it is now.
 */
export function useDrop(
  changes: TaskChanges,
  {
    scope,
    onHold,
    onFocus,
  }: {
    scope: string;
    onHold: (held: Held | null) => void;
    onFocus: (row: { id: string; key?: string }, day: LocalDate) => void;
  },
): { drop: (task: StoredTask, dates: TaskDates, day: LocalDate) => void; question: ReactNode } {
  const { timeZone } = useDates();
  const { store } = useTasks();
  const announce = useAnnounce();
  const titleId = useId();
  const [asked, setAsked] = useState<{ occurrence: OpenOccurrence; dates: TaskDates; day: LocalDate } | null>(null);
  const noFocus = useRef<HTMLElement>(null);

  function letGo(task: StoredTask, day: LocalDate) {
    flushSync(() => {
      onHold(null);
      setAsked(null);
    });
    onFocus({ id: task.id, key: rowKey(task) }, day);
  }

  function handleSaved({ message, newId }: SavedRule, { id }: StoredTask, dates: TaskDates, day: LocalDate) {
    // A new rule gives the row another name.
    const now = store.getView().tasks.get(id);
    if (newId) onFocus({ id: newId }, day);
    else if (now && isSameTime(now, dates)) onFocus({ id, key: rowKey(now) }, day);
    announce(message);
  }

  async function dropRepeating(row: StoredTask, dates: TaskDates, day: LocalDate) {
    flushSync(() => onHold({ key: rowKey(row), dates }));
    onFocus({ id: row.id, key: rowKey(row) }, day);
    const showError = (message: string) => {
      store.fail({ scope, message: message === DATES_ERROR_MESSAGE ? notMovedMessage(row.title) : message });
      return true;
    };
    const occurrence = await changes.occurrenceNow(row);
    if (typeof occurrence === "string") {
      letGo(row, day);
      showError(occurrence === "over" ? "That date is no longer open. Nothing was saved." : DATES_ERROR_MESSAGE);
      return;
    }
    const { task, stored } = occurrence;
    if (!isLastOne(stored, { originalDate: task.occurrenceDate ?? "", dates: task }, timeZone)) {
      setAsked({ occurrence, dates, day });
      return;
    }
    const outcome = await changes.moveOne(task, dates, showError);
    letGo(row, day);
    if (outcome.status === "saved") handleSaved(outcome, task, dates, day);
  }

  return {
    drop(task, dates, day) {
      if (isRepeating(task)) return void dropRepeating(task, dates, day);
      const row = { id: task.id, key: rowKey(task) };
      flushSync(
        () =>
          void changes.dragTo(task, dates).then((isSaved) => {
            // It went back, and the focus was on it.
            if (!isSaved) setTimeout(() => document.activeElement === document.body && onFocus(row, day));
          }),
      );
      onFocus(row, day);
    },
    question: asked ? (
      <Modal
        labelledBy={titleId}
        // The question takes the focus itself.
        initialFocus={noFocus}
        onClose={() => letGo(asked.occurrence.task, asked.day)}
        className="max-h-[calc(100dvh-1rem)] w-[min(calc(100vw-2rem),22rem)] max-w-none overflow-y-auto p-4"
      >
        <ChangeQuestion
          titleId={titleId}
          occurrence={asked.occurrence}
          dates={asked.dates}
          changes={changes}
          onSaved={(saved) => handleSaved(saved, asked.occurrence.task, asked.dates, asked.day)}
          onClose={() => letGo(asked.occurrence.task, asked.day)}
        />
      </Modal>
    ) : null,
  };
}
