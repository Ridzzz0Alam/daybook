"use client";

import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { describeRule } from "@/modules/recurrence/domain/rule-words";
import { ruleFrom } from "@/modules/tasks/domain/change-repeats";
import { shapeOf, type StoredRepeat } from "@/modules/tasks/domain/repeats";
import { DateField } from "../dates/date-field";
import { type DateContext, weekdayText } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import { usePausedStatus } from "../dates/use-paused-status";
import { busyStyle, primaryButton, secondaryButton } from "../shell/styles";
import type { StoredTask } from "../tasks/task-state";
import type { SavedRule } from "../tasks/use-repeat-changes";
import type { TaskChanges } from "../tasks/use-task-changes";
import { checkDraft, type Choice, choicesFor, draftOf, FIELDS, newDraft, type RepeatDraft, type RepeatErrors, toggleWeekday, type Unit } from "./draft";
import { FieldError, Line, Note, NumberField, select } from "./form-parts";
import { MonthDayField } from "./month-day-field";
import { type Preview, previewOf } from "./preview";
import { dateList } from "./repeat-text";
import { WeekdayButtons } from "./weekday-buttons";

const UNITS: [Unit, string][] = [
  ["daily", "days"],
  ["weekly", "weeks"],
  ["monthly", "months"],
  ["yearly", "years"],
];
const ENDS: [RepeatDraft["end"], string][] = [
  ["never", "Never"],
  ["until", "On a date"],
  ["count", "After a number of times"],
];

const datesText = ({ dates }: Preview, context: DateContext) =>
  `Next dates: ${dateList(dates, context)}${dates.length < 3 ? ". Then it ends." : ""}`;

/**
 * The fields of the Repeat dialog. `stored` is what the task repeats by, or `null`. The dialog closes with `onClose` once
 * the rule is saved, or if there was nothing to change. `onSaved` also comes if the dialog is gone by then: the date it was
 * opened for may be part of another task now.
 */
export function RepeatForm({
  task,
  stored,
  changes,
  onSaved,
  onClose,
  onStop,
}: {
  task: StoredTask;
  stored: StoredRepeat | null;
  changes: TaskChanges;
  onSaved: (outcome: SavedRule) => void;
  onClose: () => void;
  onStop: () => void;
}) {
  const context = useDates();
  const { timeZone, weekStart } = context;
  const id = useId();
  const date = shapeOf(task)?.date ?? context.today;
  const occurrence = { originalDate: task.occurrenceDate ?? date, dates: task };
  const from = stored && { stored, occurrence };
  /** With the number of times that are left. */
  const rule = stored && ruleFrom(stored, occurrence, timeZone);
  const [draft, setDraft] = useState(() => (rule ? draftOf(rule, date) : newDraft(date)));
  const [errors, setErrors] = useState<RepeatErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { status, sayAfterPause } = usePausedStatus();
  const isOpen = useRef(false);
  const firstField = useRef<HTMLSelectElement>(null);

  const check = (value: RepeatDraft) => checkDraft(value, { date, weekStart, stored: rule });
  const previewFor = (value: RepeatDraft) => {
    const { rule: next } = check(value);
    return next && previewOf(next, task, from, timeZone);
  };
  const preview = previewFor(draft);
  const moveText = (shown: Preview) => {
    const [first] = shown.dates;
    if (!shown.isMoved || !first) return null;
    return `The due date moves from ${weekdayText(task, context)} to ${weekdayText(first, context)}, the first date that fits.`;
  };

  useEffect(() => {
    isOpen.current = true;
    // The dialog is open by now, perhaps for a while already with "Loading…" in it.
    firstField.current?.focus();
    return () => {
      isOpen.current = false;
    };
  }, []);

  function change(next: Partial<RepeatDraft>) {
    const changed = { ...draft, ...next };
    setDraft(changed);
    setErrors({});
    setSaveError(null);
    const shown = previewFor(changed);
    const texts = shown && [`${describeRule(shown.repeat)}.`, moveText(shown), datesText(shown, context)];
    sayAfterPause(texts ? texts.filter(Boolean).join(" ") : "");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const { rule: next, errors: wrong } = check(draft);
    if (!next) {
      flushSync(() => setErrors(wrong));
      const first = FIELDS.find((name) => wrong[name]);
      if (first) document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    // Another first day of the week in the settings is no change to the rule.
    if (rule && writeRule({ ...next, weekStart: rule.weekStart }) === writeRule(rule)) return onClose();
    setBusy(true);
    setSaveError(null);
    const outcome = await changes.saveRule(task, next, (message) => {
      if (isOpen.current) setSaveError(message);
      return isOpen.current;
    });
    if (isOpen.current) {
      setBusy(false);
      if (outcome.status !== "failed") onClose();
    }
    if (outcome.status === "saved") onSaved(outcome);
  }

  const { choice, unit, end } = draft;
  const isCustom = choice === "custom";
  const usesFebruary = date.endsWith("-02-29") && (choice === "yearly" || (isCustom && unit === "yearly"));
  const countNote = `${id}-count-note`;
  return (
    <form noValidate onSubmit={(event) => void save(event)} className="space-y-3">
      {stored ? <p className="text-sm text-ink-secondary">Changes this one and all later ones.</p> : null}
      <Line label="Repeats" htmlFor={`${id}-choice`}>
        <select
          ref={firstField}
          id={`${id}-choice`}
          value={choice}
          onChange={(event) => change({ choice: event.target.value as Choice })}
          className={select}
        >
          {choicesFor(date, rule).map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Line>
      {isCustom ? (
        <>
          <Line label="Every" htmlFor={`${id}-interval`}>
            <div className="flex gap-2">
              <NumberField
                id={`${id}-interval`}
                value={draft.interval}
                error={errors.interval}
                onChange={(interval) => change({ interval })}
              />
              <select
                aria-label="Unit"
                value={unit}
                onChange={(event) => change({ unit: event.target.value as Unit })}
                className={select}
              >
                {UNITS.map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <FieldError id={`${id}-interval`} message={errors.interval} />
          </Line>
          {unit === "weekly" ? (
            <div>
              <p aria-hidden="true" className="mb-1 text-sm font-medium">
                On
              </p>
              <WeekdayButtons
                weekStart={weekStart}
                pressed={draft.weekdays}
                onToggle={(weekday) => change(toggleWeekday(draft, weekday))}
              />
            </div>
          ) : null}
          {unit === "monthly" ? (
            <div>
              <p aria-hidden="true" className="text-sm font-medium">
                On
              </p>
              <MonthDayField id={`${id}-day`} draft={draft} error={errors.day} weekStart={weekStart} onChange={change} />
            </div>
          ) : null}
        </>
      ) : null}
      {usesFebruary ? <Note>Other years use 28 February.</Note> : null}
      <Line label="Ends" htmlFor={`${id}-end`}>
        <select
          id={`${id}-end`}
          value={end}
          onChange={(event) => change({ end: event.target.value as RepeatDraft["end"] })}
          className={select}
        >
          {ENDS.map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
        {end === "count" ? (
          <div className="flex items-center gap-2 text-sm">
            <NumberField
              id={`${id}-count`}
              label="Number of times"
              value={draft.count}
              error={errors.count}
              note={countNote}
              onChange={(count) => change({ count })}
            />
            <span id={countNote}>
              times. <span className="text-ink-secondary">The first date counts.</span>
            </span>
          </div>
        ) : null}
        <FieldError id={`${id}-count`} message={errors.count} />
      </Line>
      {end === "until" ? (
        <DateField
          id={`${id}-until`}
          label="Last day"
          placeholder="YYYY-MM-DD"
          value={draft.until}
          error={errors.until}
          onChange={(until) => change({ until })}
        />
      ) : null}
      <div className="space-y-1 border-t border-border-hairline pt-3 text-sm">
        {preview ? (
          <>
            <p className="font-medium">{describeRule(preview.repeat)}</p>
            {preview.isMoved ? <p>{moveText(preview)}</p> : null}
            <p className="text-ink-secondary">{datesText(preview, context)}</p>
          </>
        ) : (
          <p className="text-ink-secondary">The next dates show here once every field is right.</p>
        )}
        <p role="status" className="sr-only">
          {status}
        </p>
      </div>
      {saveError ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {saveError}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2 border-t border-border-hairline pt-4">
        {stored ? (
          <button type="button" onClick={onStop} className={`${secondaryButton} mr-auto px-3 text-danger-ink`}>
            Stop repeating
          </button>
        ) : null}
        <button type="button" onClick={onClose} className={`${secondaryButton} px-3`}>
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
  );
}
