"use client";

import { useState } from "react";
import type { RepeatRule, Weekday } from "@/modules/recurrence/domain/rule";
import { describeRule } from "@/modules/recurrence/domain/rule-words";
import { shapeOf } from "@/modules/tasks/domain/repeats";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import { weekdayText } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import { usePausedStatus } from "../dates/use-paused-status";
import { busyStyle, primaryButton, secondaryButton } from "../shell/styles";
import type { OpenOccurrence } from "../tasks/actions/use-repeat-changes";
import { ruleOnNewDay, toggleDay, weekdayIn } from "./new-day";
import { previewOf } from "./preview";
import { previewText } from "./repeat-text";
import { WEEKDAY_NAMES, WeekdayButtons } from "./weekday-buttons";

/** Shows the rule that a repeating task gets because its new day is not in the old one. The user can choose other weekdays. */
export function NewRepeat({
  occurrence: { task, stored },
  dates,
  busy,
  error,
  onSave,
  onBack,
  onClose,
}: {
  occurrence: OpenOccurrence;
  dates: TaskDates;
  busy: boolean;
  error: string | null;
  onSave: (rule: RepeatRule) => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const context = useDates();
  const { status, sayAfterPause } = usePausedStatus();
  const from = { originalDate: task.occurrenceDate ?? "", dates: task };
  const [suggested] = useState(() => ruleOnNewDay(stored, from, dates, context.timeZone));
  const [rule, setRule] = useState(suggested);
  const newDay = weekdayIn(shapeOf(dates)?.date ?? context.today);
  const previewFor = (value: RepeatRule) => previewOf(value, dates, { stored, occurrence: from }, context);
  const preview = previewFor(rule);
  const name = rule.freq === "weekly" ? WEEKDAY_NAMES[newDay] : weekdayText({ ...dates, dueAt: null, dueDate: shapeOf(dates)?.date ?? null }, context);

  function toggle(weekday: Weekday) {
    const next = toggleDay(rule, weekday, newDay);
    if (next === rule) return;
    setRule(next);
    const shown = previewFor(next);
    if (shown) sayAfterPause(`${describeRule(shown.repeat)}. ${previewText(shown.dates, context)}`);
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && preview) onSave(rule);
      }}
      className="space-y-3 text-sm"
    >
      <p>{name} is not in the repeat, so the repeat changes too.</p>
      {suggested.freq === "weekly" && suggested.weekdays && suggested.weekdays.length > 1 && rule.freq === "weekly" ? (
        <div>
          <p aria-hidden="true" className="mb-1 font-medium">
            On
          </p>
          <WeekdayButtons
            weekStart={context.weekStart}
            pressed={[...(rule.weekdays ?? [])]}
            fixed={newDay}
            onToggle={toggle}
          />
        </div>
      ) : null}
      {preview ? (
        <div className="space-y-1">
          <p className="font-medium">{describeRule(preview.repeat)}</p>
          <p className="text-ink-secondary">{previewText(preview.dates, context)}</p>
        </div>
      ) : (
        <p role="alert" className="text-danger-ink">
          The repeat ends before that date. Change its end with “Repeat” first.
        </p>
      )}
      <p role="status" className="sr-only">
        {status}
      </p>
      {error ? (
        <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-danger-ink">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2 border-t border-border-hairline pt-4">
        <button type="button" onClick={onBack} className={secondaryButton}>
          Back
        </button>
        <button type="button" onClick={onClose} className={`${secondaryButton} ml-auto`}>
          Cancel
        </button>
        {preview ? (
          <button
            type="submit"
            aria-disabled={busy ? "true" : undefined}
            aria-busy={busy ? "true" : undefined}
            className={`${primaryButton} ${busyStyle}`}
          >
            Save
          </button>
        ) : null}
      </div>
    </form>
  );
}
