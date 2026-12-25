"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useDates } from "../../dates/dates-provider";
import { insetFocusRing } from "../../shell/styles";
import { hourText } from "../calendar-text";
import { useDrag } from "../drag/drag-context";
import { hourForKey, type HourPlace, openingHour } from "./columns";
import type { DayHours } from "./day-hours";

/** What the hours of one day need so that those of all days are one stop for Tab. `active` is the hour that Tab reaches. */
export type SlotFocus = {
  active: number | null;
  onActive: (index: number) => void;
  onKeyDown: (event: KeyboardEvent) => void;
};

/** One stop for Tab in the hours of these days, which are inside `root`. The arrow keys go from hour to hour and day to day. */
export function useSlotFocus(days: DayHours[]) {
  const { now } = useDates();
  const root = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<HourPlace | null>(null);
  // Tab starts where the hours open, not at midnight. In another zone, a chosen hour may be gone.
  const active = chosen && days[chosen.column]?.hours[chosen.index] ? chosen : openingHour(days, now);

  function handleKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = hourForKey(event.key, active, days);
    if (!next) return;
    event.preventDefault();
    flushSync(() => setChosen(next));
    root.current?.querySelector<HTMLElement>("[data-hour][tabindex='0']")?.focus();
  }

  const focusOf = (column: number): SlotFocus => ({
    active: column === active.column ? active.index : null,
    onActive: (index) => setChosen({ column, index }),
    onKeyDown: handleKeyDown,
  });
  return { root, focusOf };
}

/** A button for each hour, behind the tasks. `dayName` is for hours that are beside those of other days. */
export function HourSlots({
  hours,
  dayName,
  focus,
  onAdd,
}: {
  hours: DayHours;
  dayName?: string;
  focus: SlotFocus;
  onAdd: (at: Date) => void;
}) {
  const context = useDates();
  const { isDragging } = useDrag();
  return (
    <div role="group" aria-label="Add at a time" onKeyDown={focus.onKeyDown}>
      {hours.hours.map((hour, index) => (
        <button
          key={hour.top}
          type="button"
          data-hour
          tabIndex={index === focus.active ? 0 : -1}
          aria-label={`Add task at ${hourText(hour, context)}${dayName ? ` on ${dayName}` : ""}`}
          onFocus={() => focus.onActive(index)}
          onClick={() => onAdd(hour.at)}
          style={{ top: hour.top, height: hour.height }}
          className={`absolute inset-x-0 border-t border-border-hairline ${isDragging ? "" : "hover:bg-surface-hover"} ${insetFocusRing}`}
        />
      ))}
    </div>
  );
}
