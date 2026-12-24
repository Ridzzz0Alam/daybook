"use client";

import type { LocalDate } from "@/lib/dates/local-date";
import { iconButton } from "../dates/date-field";
import { ChevronIcon } from "../shell/icons";
import { secondaryButton } from "../shell/styles";
import { stepPeriod } from "./address";

/** "Previous", "Today" and "Next". `onMove` gets the first day of the period, or `null` for the one from today. */
export function DateNavigation({ from, onMove }: { from: LocalDate; onMove: (from: LocalDate | null) => void }) {
  const step = (side: -1 | 1, label: string) => {
    const target = stepPeriod(from, side);
    return (
      <button
        type="button"
        aria-label={label}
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
    <div role="group" aria-label="Date navigation" className="ml-auto flex shrink-0 items-center gap-1">
      {step(-1, "Previous period")}
      <button type="button" onClick={() => onMove(null)} className={`${secondaryButton} max-sm:px-2.5`}>
        Today
      </button>
      {step(1, "Next period")}
    </div>
  );
}
