"use client";

import type { KeyboardEvent, RefObject } from "react";
import { flushSync } from "react-dom";
import { addDays, type LocalDate, startOfWeek } from "@/lib/dates/local-date";
import { ChevronIcon } from "../shell/icons";
import { focusRing } from "../shell/styles";
import { formatDate } from "./date-text";
import { useDates } from "./dates-provider";
import { dayForKey, hasMonthBeside, stepMonths, weeksOf } from "./month";

const SIDES = [
  { step: -1, label: "Previous month" },
  { step: 1, label: "Next month" },
] as const;

/** "Mo" for "Mon". Other scripts have no such short form, so there the name stays as the browser gives it. */
const shorten = (weekday: string) => weekday.replace(/^(\p{Script=Latin}{2}).*$/u, "$1");

/**
 * One month of days to choose from. `active` is the day that the keys move from, and the only one that Tab reaches;
 * `selected` is the one that was chosen.
 */
export function MonthGrid({
  id,
  active,
  activeRef,
  selected,
  onActive,
  onSelect,
}: {
  id: string;
  active: LocalDate;
  activeRef: RefObject<HTMLButtonElement | null>;
  selected: LocalDate | undefined;
  onActive: (date: LocalDate) => void;
  onSelect: (date: LocalDate) => void;
}) {
  const { today, weekStart, locale } = useDates();
  const weeks = weeksOf(active, weekStart);
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(startOfWeek(active, weekStart), index);
    return {
      long: formatDate(day, locale, { weekday: "long" }),
      short: shorten(formatDate(day, locale, { weekday: "short" })),
    };
  });

  function handleKeyDown(event: KeyboardEvent) {
    // Alt and an arrow go back in the browser, for example.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = dayForKey(active, event, weekStart);
    if (!next) return;
    event.preventDefault();
    flushSync(() => onActive(next));
    activeRef.current?.focus();
  }

  const [previous, next] = SIDES.map(({ step, label }) => {
    const isPossible = hasMonthBeside(active, step);
    return (
      <button
        key={step}
        type="button"
        aria-label={label}
        aria-disabled={isPossible ? undefined : "true"}
        onClick={() => {
          if (isPossible) onActive(stepMonths(active, step));
        }}
        className={`flex size-10 items-center justify-center rounded-lg hover:bg-surface-hover aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent ${step === -1 ? "rotate-180" : ""} ${focusRing}`}
      >
        <ChevronIcon open={false} />
      </button>
    );
  });

  return (
    <div>
      <div className="flex items-center justify-between">
        {previous}
        <h2 id={`${id}-month`} aria-live="polite" className="text-sm font-medium">
          {formatDate(active, locale, { month: "long", year: "numeric" })}
        </h2>
        {next}
      </div>
      {/* As high as six weeks, so that nothing moves from one month to the next. */}
      <div className="h-[16.5rem]">
        <table role="grid" aria-labelledby={`${id}-month`} onKeyDown={handleKeyDown} className="mx-auto">
          <thead>
            <tr className="h-6">
              {weekdays.map(({ long, short }) => (
                <th key={long} scope="col" abbr={long} className="p-0 text-xs font-normal text-ink-secondary">
                  {short}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, index) => (
              <tr key={index}>
                {week.map((date, weekday) => (
                  <td key={weekday} className="p-0">
                    {date ? (
                      <button
                        ref={date === active ? activeRef : undefined}
                        type="button"
                        tabIndex={date === active ? 0 : -1}
                        aria-label={formatDate(date, locale, { dateStyle: "full" })}
                        aria-current={date === today ? "date" : undefined}
                        aria-pressed={date === selected}
                        onClick={() => onSelect(date)}
                        className={`relative flex size-10 items-center justify-center rounded-lg text-sm tabular-nums focus-visible:z-10 ${focusRing} ${
                          date === selected
                            ? "bg-accent-primary font-medium text-accent-primary-ink"
                            : `hover:bg-surface-hover ${date === today ? "font-medium ring-1 ring-border-control ring-inset" : ""}`
                        }`}
                      >
                        {Number(date.slice(8))}
                      </button>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
