"use client";

import type { LocalDate } from "@/lib/dates/local-date";
import { iconButton } from "../dates/date-field";
import { ChevronIcon } from "../shell/icons";
import { Segmented } from "../shell/segmented";
import { secondaryButton } from "../shell/styles";
import { type CalendarViewName, stepFrom } from "./address";

const STEPS: Record<CalendarViewName, string> = { agenda: "period", month: "month", day: "day" };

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
  ["day", "Day"],
] as const;

/** In a narrow bar it has a line of its own, which is all buttons. */
export function ViewSwitcher({ view, onChange }: { view: CalendarViewName; onChange: (view: CalendarViewName) => void }) {
  return (
    <Segmented
      label="Calendar view"
      options={OPTIONS}
      value={view}
      onChange={onChange}
      className="order-last w-full @2xl/bar:order-none @2xl/bar:w-auto"
      buttonStyle="h-11 flex-1 lg:h-8"
    />
  );
}
