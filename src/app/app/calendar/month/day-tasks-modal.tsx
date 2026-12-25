"use client";

import { type ReactNode, useId, useRef } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { iconButton } from "../../dates/date-field";
import { useDates } from "../../dates/dates-provider";
import { CloseIcon } from "../../shell/icons";
import { Modal } from "../../shell/modal";
import { primaryButton, secondaryButton } from "../../shell/styles";
import type { StoredTask } from "../../tasks/store/task-state";
import { fullDate } from "../calendar-text";
import { DayRows, type TaskActions } from "../shared/day-rows";

const EMPTY = {
  ready: "No tasks on this day.",
  loading: "Loading…",
  failed: "Could not load calendar tasks. Please try again.",
};

/**
 * All tasks of a day, or those that overlap, for which there was no room. Opening a task, or choosing something in its
 * menu, closes this first: what happens then is on the page.
 */
export function DayTasksModal({
  day,
  tasks,
  status,
  failures,
  isPart,
  onOpenDay,
  onAdd,
  onClose,
  actionsFor,
  onOpen,
  ...actions
}: TaskActions & {
  day: LocalDate;
  tasks: StoredTask[];
  /** Whether the tasks of this day are there. */
  status: keyof typeof EMPTY;
  /** What could not be saved. The page says it too, but that is behind this. */
  failures: ReactNode;
  /** Whether these are not all tasks of the day. */
  isPart: boolean;
  onOpenDay: () => void;
  onAdd: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const close = useRef<HTMLButtonElement>(null);
  const context = useDates();
  return (
    <Modal
      labelledBy={id}
      initialFocus={close}
      onClose={onClose}
      className="max-h-[80dvh] w-[min(calc(100vw-2rem),26rem)] overflow-y-auto p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="text-base font-semibold">
          {fullDate(day, context)}
        </h2>
        <button ref={close} type="button" aria-label="Close" onClick={onClose} className={iconButton}>
          <CloseIcon />
        </button>
      </div>
      {failures}
      {tasks.length > 0 ? (
        <DayRows
          {...actions}
          day={day}
          tasks={tasks}
          actionsFor={(task) =>
            actionsFor(task).map((action) => ({
              ...action,
              onSelect: () => {
                onClose();
                action.onSelect();
              },
            }))
          }
          onOpen={(task) => {
            onClose();
            onOpen(task);
          }}
        />
      ) : (
        <p className="py-6 text-center text-sm text-ink-secondary">{EMPTY[status]}</p>
      )}
      {isPart ? null : (
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onOpenDay} className={secondaryButton}>
            Open day view
          </button>
          <button type="button" onClick={onAdd} className={primaryButton}>
            + Add task
          </button>
        </div>
      )}
    </Modal>
  );
}
