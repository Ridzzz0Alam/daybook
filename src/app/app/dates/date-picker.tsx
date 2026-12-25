"use client";

import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { addDays, type LocalDate, startOfWeek } from "@/lib/dates/local-date";
import { hasDates } from "@/modules/tasks/domain/schedule";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import { useAnnounce } from "../shell/app-shell";
import { CloseIcon } from "../shell/icons";
import { Modal } from "../shell/modal";
import { busyStyle, focusRing, primaryButton, secondaryButton } from "../shell/styles";
import type { StoredTask } from "../tasks/store/task-state";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import { DateField, iconButton } from "./date-field";
import { dueText } from "./date-text";
import { useDates } from "./dates-provider";
import {
  checkDraft,
  type DateDraft,
  type DateErrors,
  type DateField as FieldName,
  draftOf,
  dueDayOf,
  isSameDates,
  phraseDates,
  pickDueDay,
  RULE_REFUSED,
  startTimeOf,
  typeDueDate,
  withoutTime,
} from "./draft";
import { MonthGrid } from "./month-grid";
import { fullTextOf, shortTextOf } from "./typed-date";
import { usePausedStatus } from "./use-paused-status";

const FIELDS: FieldName[] = ["dueDate", "dueTime", "startDate", "startTime"];

const presetButton = `h-11 rounded-lg border border-border-control text-sm font-medium hover:bg-surface-hover lg:h-10 ${focusRing}`;

/** The dialog that sets, changes and removes the dates of a task. Nothing is saved before "Save". */
export function DatePicker({ task, changes, onClose }: { task: StoredTask; changes: TaskChanges; onClose: () => void }) {
  const context = useDates();
  const { today, timeZone, weekStart } = context;
  const announce = useAnnounce();
  const id = useId();
  /** The task as it was. While the new dates are being saved, `task` has them already. */
  const [saved] = useState(task);
  const [draft, setDraft] = useState(() => draftOf(saved, timeZone));
  /** The day in the grid that the keys move from. */
  const [active, setActive] = useState(() => dueDayOf(draft) ?? today);
  const [errors, setErrors] = useState<DateErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { status, sayAfterPause } = usePausedStatus();
  const activeDay = useRef<HTMLButtonElement>(null);
  const isOpen = useRef(false);
  const { dates, errors: wrong, skipped } = checkDraft(draft, saved, timeZone);
  const canRepeat = !saved.completedAt && !isRepeating(saved);
  const { dueTime, start } = draft;
  const dueDay = dueDayOf(draft);
  /** The date that a phrase means, in full, with its repeat. */
  const refusal = RULE_REFUSED[saved.completedAt ? "completed" : "repeating"];
  const noteOf = (value: DateDraft) => {
    if (value.isRuleRefused) return refusal;
    const phrase = phraseDates(value, saved, timeZone);
    return phrase ? fullTextOf(phrase, value.rule ?? null, context) : "";
  };

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  const focusOn = (name: string) => document.getElementById(`${id}-${name}`)?.focus();

  function change(next: Partial<DateDraft>) {
    const changed = { ...draft, ...next };
    setDraft(changed);
    setErrors({});
    setSaveError(null);
    sayAfterPause(noteOf(changed));
  }

  /** The grid goes to the new day, if there is one. */
  function changeDue(next: DateDraft) {
    change(next);
    setActive(dueDayOf(next) ?? active);
  }

  const pickDay = (day: LocalDate) => changeDue(pickDueDay(draft, day));

  /** For a button that goes away when it is pressed: the focus moves to what takes its place. */
  function swap(next: Partial<DateDraft>, focusName: string) {
    flushSync(() => change(next));
    focusOn(focusName);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!dates) {
      flushSync(() => setErrors(draft.isRuleRefused ? { ...wrong, dueDate: refusal } : wrong));
      const first = FIELDS.find((field) => wrong[field]);
      if (first) focusOn(first);
      return;
    }
    const rule = draft.rule ?? null;
    if (!rule && isSameDates(dates, saved)) return onClose();
    setBusy(true);
    setSaveError(null);
    const outcome = await changes.setDates(task, dates, rule, (message) => {
      if (isOpen.current) setSaveError(message);
      return isOpen.current;
    });
    if (!isOpen.current) return;
    setBusy(false);
    if (outcome === "failed") return;
    onClose();
    if (outcome === "gone") return;
    if (rule) return announce(`Due date of “${task.title}”: ${shortTextOf(dates, rule, context)}.`);
    const due = dueText({ ...dates, completedAt: task.completedAt }, context);
    if (due) announce(`Due date of “${task.title}”: ${due.text}.`);
  }

  function remove() {
    if (busy) return;
    onClose();
    void changes.removeDates(saved);
  }

  const presets: [string, LocalDate][] = [
    ["Today", today],
    ["Tomorrow", addDays(today, 1)],
    ["Next week", addDays(startOfWeek(today, weekStart), 7)],
  ];
  const field = (name: FieldName) => ({ id: `${id}-${name}`, error: errors[name] });

  return (
    <Modal
      labelledBy={`${id}-title`}
      initialFocus={activeDay}
      onClose={onClose}
      className="w-[min(calc(100vw-2rem),22rem)] p-4"
    >
      <form noValidate onSubmit={(event) => void save(event)} className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id={`${id}-title`} className="text-base font-semibold">
            Choose date
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className={iconButton}>
            <CloseIcon />
          </button>
        </div>
        <DateField
          {...field("dueDate")}
          isStacked
          label="Due date"
          placeholder="e.g. tomorrow 5pm or 2027-03-05"
          value={draft.dueDate}
          // The error says the same.
          note={errors.dueDate ? undefined : noteOf(draft)}
          onChange={(text) => changeDue(typeDueDate(draft, text, context, canRepeat))}
        />
        <div className="grid grid-cols-3 gap-2">
          {presets.map(([label, date]) => (
            <button key={label} type="button" onClick={() => pickDay(date)} className={presetButton}>
              {label}
            </button>
          ))}
        </div>
        <MonthGrid
          id={id}
          active={active}
          activeRef={activeDay}
          selected={dueDay}
          onActive={setActive}
          onSelect={pickDay}
        />
        <div>
          <div className="space-y-2">
            {dueTime === null ? (
              <AddButton id={`${id}-add-time`} onClick={() => swap({ dueTime: "" }, "dueTime")}>
                + Add time
              </AddButton>
            ) : (
              <DateField
                {...field("dueTime")}
                label="Time"
                placeholder="HH:MM"
                value={dueTime}
                onChange={(text) => change({ dueTime: text })}
                remove={{ label: "Remove time", onClick: () => swap(withoutTime(draft), "add-time") }}
              />
            )}
            {start === null ? (
              <AddButton
                id={`${id}-add-start`}
                isDisabled={!dueDay}
                onClick={() => swap({ start: { date: dueDay ?? "", time: null } }, "startDate")}
              >
                + Add start
              </AddButton>
            ) : (
              <>
                <DateField
                  {...field("startDate")}
                  label="Start date"
                  placeholder="YYYY-MM-DD"
                  value={start.date}
                  onChange={(date) => change({ start: { ...start, date } })}
                  remove={{ label: "Remove start", onClick: () => swap({ start: null }, "add-start") }}
                />
                {dueTime === null ? null : (
                  <DateField
                    {...field("startTime")}
                    label="Start time"
                    placeholder="HH:MM"
                    value={startTimeOf(draft)}
                    onChange={(time) => change({ start: { ...start, time } })}
                  />
                )}
              </>
            )}
          </div>
          <div role="status" className="text-sm text-ink-secondary">
            <p className="sr-only">{status}</p>
            {skipped.map(({ entered, savedAs }) => (
              <p key={entered} className="mt-2">
                Clocks skip {entered} on this day in {timeZone}. It will be saved as {savedAs}.
              </p>
            ))}
          </div>
        </div>
        {saveError ? (
          <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
            {saveError}
          </p>
        ) : null}
        <div className="flex gap-2 border-t border-border-hairline pt-4">
          {hasDates(saved) ? (
            <button
              type="button"
              aria-disabled={busy ? "true" : undefined}
              onClick={remove}
              className={`${secondaryButton} text-danger-ink aria-disabled:cursor-default aria-disabled:opacity-50`}
            >
              Remove
            </button>
          ) : null}
          <button type="button" onClick={onClose} className={`${secondaryButton} ml-auto`}>
            Cancel
          </button>
          <button
            type="submit"
            aria-disabled={busy ? "true" : undefined}
            aria-busy={busy ? "true" : undefined}
            className={`${primaryButton} ${busyStyle}`}
          >
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AddButton({
  id,
  isDisabled = false,
  onClick,
  children,
}: {
  id: string;
  isDisabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      id={id}
      type="button"
      aria-disabled={isDisabled ? "true" : undefined}
      onClick={() => {
        if (!isDisabled) onClick();
      }}
      className={`flex h-11 items-center rounded-lg px-2 text-sm font-medium hover:bg-surface-hover aria-disabled:cursor-default aria-disabled:opacity-50 lg:h-10 ${focusRing}`}
    >
      {children}
    </button>
  );
}
