"use client";

import { type KeyboardEvent, useRef, useState } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { timeText } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import { insetFocusRing } from "../shell/styles";
import { ROOMY, useMedia, WIDE } from "../shell/use-media";
import { rowKey } from "../tasks/repeat-state";
import type { StoredTask } from "../tasks/task-state";
import { hourText } from "./calendar-text";
import { type Box, type DayHours, minuteOf, placeTasks, startHour } from "./day-hours";
import type { TaskActions } from "./day-rows";
import { TaskBlock } from "./task-block";

/** What is in the hours of one day: the tasks at their time, the hours to add one at, and the line for now. */
export function DayColumn({
  day,
  hours,
  tasks,
  onAdd,
  onList,
  ...actions
}: TaskActions & {
  day: LocalDate;
  hours: DayHours;
  tasks: StoredTask[];
  onAdd: (at: Date) => void;
  onList: (tasks: StoredTask[]) => void;
}) {
  const context = useDates();
  const { now, today } = context;
  // As high as a finger or a pointer needs, and as many as are still readable.
  const minHeight = useMedia(WIDE, true) ? 36 : 44;
  const maxColumns = useMedia(ROOMY, true) ? 5 : 3;
  const boxes = placeTasks(tasks, hours, { minHeight, maxColumns });

  return (
    <div className="relative min-w-0 flex-1 border-l border-border-hairline" style={{ height: hours.minutes }}>
      {boxes.length > 0 ? (
        <ul role="list" aria-label="Tasks with a time">
          {boxes.map((box) =>
            box.kind === "task" ? (
              <TaskBlock key={rowKey(box.task)} {...actions} style={placeOf(box)} task={box.task} day={day} />
            ) : (
              <li key={`more ${box.top}`} style={placeOf(box)} className="absolute z-10">
                <button
                  type="button"
                  aria-label={`Show ${box.hiddenCount} more overlapping ${box.hiddenCount === 1 ? "task" : "tasks"} at ${timeText(box.at, context)}`}
                  onClick={() => onList(box.tasks)}
                  className={`h-full w-full rounded-lg border border-border-control bg-surface-card px-1 text-xs font-medium hover:bg-surface-hover ${insetFocusRing}`}
                >
                  +{box.hiddenCount} more
                </button>
              </li>
            ),
          )}
        </ul>
      ) : null}
      <HourSlots hours={hours} onAdd={onAdd} />
      {day === today ? (
        <div
          aria-hidden="true"
          data-now
          style={{ top: minuteOf(hours, now) }}
          className="pointer-events-none absolute inset-x-0 z-20 h-0.5 -translate-y-1/2 bg-danger-border"
        >
          <span className="absolute top-1/2 left-0 size-2 -translate-1/2 rounded-full bg-danger-border" />
        </div>
      ) : null}
    </div>
  );
}

const placeOf = ({ top, height, column, columns }: Box) => ({
  top,
  height,
  left: `calc(${(column * 100) / columns}% + 1px)`,
  width: `calc(${100 / columns}% - 2px)`,
});

/** A button for each hour, behind the tasks. They are one stop for Tab; the arrow keys go from hour to hour. */
function HourSlots({ hours: day, onAdd }: { hours: DayHours; onAdd: (at: Date) => void }) {
  const { hours } = day;
  const context = useDates();
  const root = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  // Tab starts where the hours open, not at midnight.
  const active = Math.min(chosen ?? startHour(day, context.now), hours.length - 1);

  function handleKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const last = hours.length - 1;
    const next = { ArrowUp: active - 1, ArrowDown: active + 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const index = Math.min(Math.max(next, 0), last);
    setChosen(index);
    root.current?.querySelectorAll<HTMLElement>("button")[index]?.focus();
  }

  return (
    <div ref={root} role="group" aria-label="Add at a time" onKeyDown={handleKeyDown}>
      {hours.map((hour, index) => (
        <button
          key={hour.top}
          type="button"
          tabIndex={index === active ? 0 : -1}
          aria-label={`Add task at ${hourText(hour, context)}`}
          onFocus={() => setChosen(index)}
          onClick={() => onAdd(hour.at)}
          style={{ top: hour.top, height: hour.height }}
          className={`absolute inset-x-0 border-t border-border-hairline hover:bg-surface-hover ${insetFocusRing}`}
        />
      ))}
    </div>
  );
}
