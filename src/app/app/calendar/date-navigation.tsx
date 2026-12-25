"use client";

import type { LocalDate } from "@/lib/dates/local-date";
import { iconButton } from "../dates/date-field";
import { ChevronIcon } from "../shell/icons";
import { Segmented } from "../shell/segmented";
import { focusRing, secondaryButton } from "../shell/styles";
import { type CalendarViewName, stepFrom } from "./address";

const STEPS: Record<CalendarViewName, string> = {
  agenda: "period",
  month: "month",
  week: "week",
  "three-days": "three days",
  day: "day",
  timeline: "four weeks",
};

/** "Previous", "Today" and "Next". `onMove` gets the new date, or `null` for today. */
export function DateNavigation({
  view,
  day,
  onMove,
}: {
  view: CalendarViewName;
  day: LocalDate;
  onMove: (date: LocalDate | null) => void;
}) {
  const step = (side: -1 | 1, name: string) => {
    const target = stepFrom(view, day, side);
    return (
      <button
        type="button"
        aria-label={`${name} ${STEPS[view]}`}
        aria-disabled={target ? undefined : "true"}
        onClick={() => {
          if (target) onMove(target);
        }}
        className={`${iconButton} aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent ${side === -1 ? "rotate-180" : ""}`}
      >
        <ChevronIcon open={false} />
      </button>
    );
  };
  return (
    <div role="group" aria-label="Date navigation" className="ml-auto flex shrink-0 items-center gap-1 max-sm:gap-0">
      {step(-1, "Previous")}
      <button type="button" onClick={() => onMove(null)} className={`${secondaryButton} max-sm:px-2.5`}>
        Today
      </button>
      {step(1, "Next")}
    </div>
  );
}

const OPTIONS = [
  ["agenda", "Agenda"],
  ["month", "Month"],
  ["week", "Week"],
  ["three-days", "Three days"],
  ["day", "Day"],
  ["timeline", "Timeline"],
] as const;

/** Buttons, or a list to choose from where they do not fit. In a narrow bar that has a line of its own. */
export function ViewSwitcher({ view, onChange }: { view: CalendarViewName; onChange: (view: CalendarViewName) => void }) {
  return (
    <>
      <Segmented
        label="Calendar view"
        options={OPTIONS}
        value={view}
        onChange={onChange}
        className="max-lg:hidden @max-5xl/bar:hidden"
        buttonStyle="h-8"
      />
      <select
        aria-label="Calendar view"
        value={view}
        onChange={(event) => {
          const chosen = OPTIONS.find(([option]) => option === event.target.value);
          if (chosen) onChange(chosen[0]);
        }}
        className={`order-last h-11 w-full rounded-lg border border-border-control bg-surface-card px-3 text-sm @xl/bar:order-none @xl/bar:w-auto lg:h-9 lg:@5xl/bar:hidden ${focusRing}`}
      >
        {OPTIONS.map(([option, name]) => (
          <option key={option} value={option}>
            {name}
          </option>
        ))}
      </select>
    </>
  );
}
