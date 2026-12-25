import type { ReactNode } from "react";
import type { WeekStart } from "@/modules/settings/domain/settings";
import type { Weekday } from "@/modules/recurrence/domain/rule";
import type { Nth, RepeatDraft } from "./draft";
import { FieldError, Note, NumberField, select } from "./form-parts";
import { WEEKDAY_NAMES, weekFrom } from "./weekday-buttons";

const NTH: [Nth, string][] = [
  [1, "first"],
  [2, "second"],
  [3, "third"],
  [4, "fourth"],
  [-1, "last"],
];
const nthName = (nth: Nth) => NTH.find(([value]) => value === nth)?.[1];

/** Which day of the month: four ways to say it. Changing a field of one of them chooses it. */
export function MonthDayField({
  id,
  draft,
  error,
  weekStart,
  onChange,
}: {
  /** Of the field for the day. */
  id: string;
  draft: RepeatDraft;
  error: string | undefined;
  weekStart: WeekStart;
  onChange: (change: Partial<RepeatDraft>) => void;
}) {
  const { month, day, nth, weekday } = draft;
  const option = (value: RepeatDraft["month"], name: string, text: string, fields?: ReactNode) => (
    <div className="flex min-h-11 items-center gap-2 text-sm lg:min-h-10">
      <label className="flex min-h-11 shrink-0 items-center gap-2 lg:min-h-10">
        <input
          type="radio"
          name={`${id}-month`}
          aria-label={name}
          checked={month === value}
          onChange={() => onChange({ month: value })}
          className="size-[18px] shrink-0 accent-accent-primary"
        />
        <span aria-hidden="true">{text}</span>
      </label>
      {fields}
    </div>
  );
  const noteId = `${id}-note`;
  const isShort = month === "day" && Number(day) >= 29 && Number(day) <= 31;
  return (
    <div role="radiogroup" aria-label="On" className="space-y-1">
      {option(
        "day",
        `Day ${day} of the month`,
        "Day",
        <>
          <NumberField
            id={id}
            label="Day of the month"
            value={day}
            error={error}
            note={isShort ? noteId : undefined}
            onChange={(value) => onChange({ month: "day", day: value })}
          />
          <span aria-hidden="true">of the month</span>
        </>,
      )}
      <FieldError id={id} message={error} />
      {isShort ? <Note id={noteId}>Shorter months use their last day.</Note> : null}
      {option(
        "weekday",
        `The ${nthName(nth)} ${WEEKDAY_NAMES[weekday]}`,
        "The",
        <>
          <select
            aria-label="Which one"
            value={nth}
            onChange={(event) => onChange({ month: "weekday", nth: Number(event.target.value) as Nth })}
            className={select}
          >
            {NTH.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label="Weekday"
            value={weekday}
            onChange={(event) => onChange({ month: "weekday", weekday: event.target.value as Weekday })}
            className={select}
          >
            {weekFrom(weekStart).map((value) => (
              <option key={value} value={value}>
                {WEEKDAY_NAMES[value]}
              </option>
            ))}
          </select>
        </>,
      )}
      {option("lastDay", "The last day", "The last day")}
      {option("lastWorkingDay", "The last working day", "The last working day")}
      {month === "lastWorkingDay" ? <Note>Monday to Friday. Public holidays are not known.</Note> : null}
    </div>
  );
}
