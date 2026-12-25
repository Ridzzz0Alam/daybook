"use client";

import type { LocalDate } from "@/lib/dates/local-date";
import { timeText } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import { insetFocusRing } from "../../shell/styles";
import { useMedia, WIDE } from "../../shell/use-media";
import { rowKey } from "../../tasks/store/repeat-state";
import type { StoredTask } from "../../tasks/store/task-state";
import { fullDate, hourText } from "../calendar-text";
import { type Box, type DayHours, minuteOf, placeTasks } from "./day-hours";
import type { TaskActions } from "../shared/day-rows";
import { DragCopy } from "../drag/drag-copy";
import { useDrag } from "../drag/drag-context";
import { HourSlots, type SlotFocus } from "./hour-slots";
import { TaskBlock } from "./task-block";

/** What is in the hours of one day: the tasks at their time, the hours to add one at, and the line for now. */
export function DayColumn({
  day,
  hours,
  tasks,
  maxColumns,
  focus,
  isOneOfMany = false,
  hasOwnHours = false,
  onAdd,
  onList,
  ...actions
}: TaskActions & {
  day: LocalDate;
  hours: DayHours;
  tasks: StoredTask[];
  /** How many tasks can be side by side. */
  maxColumns: number;
  focus: SlotFocus;
  /** Whether other days are beside it. Then the name of each hour has the day. */
  isOneOfMany?: boolean;
  /** Shows the hours in the column too, because those at the side are not right for this day. */
  hasOwnHours?: boolean;
  onAdd: (at: Date) => void;
  onList: (tasks: StoredTask[]) => void;
}) {
  const context = useDates();
  const { now, today } = context;
  // As high as a finger or a pointer needs.
  const minHeight = useMedia(WIDE, true) ? 36 : 44;
  const { isTarget } = useDrag();
  const boxes = placeTasks(tasks, hours, { minHeight, maxColumns });

  return (
    <div
      data-drop="hours"
      data-day={day}
      className={`relative min-w-0 flex-1 border-l border-border-hairline ${isTarget("hours", day) ? "bg-surface-active" : ""}`}
      style={{ height: hours.minutes }}
    >
      {boxes.length > 0 ? (
        <ul
          role="list"
          aria-label="Tasks with a time"
          className={hasOwnHours ? "absolute inset-y-0 right-0 left-9" : undefined}
        >
          {boxes.map((box) =>
            box.kind === "task" ? (
              <TaskBlock key={rowKey(box.task)} {...actions} style={placeOf(box)} task={box.task} day={day} />
            ) : (
              <li key={`more ${box.top}`} style={placeOf(box)} className="absolute z-10">
                <button
                  type="button"
                  data-more-of={box.tasks.map(({ id }) => id).join(" ")}
                  aria-label={`Show ${box.hiddenCount} more overlapping ${box.hiddenCount === 1 ? "task" : "tasks"} at ${timeText(box.at, context)}`}
                  onClick={() => onList(box.tasks)}
                  className={`h-full w-full overflow-hidden rounded-lg border border-border-control bg-surface-card px-1 text-xs font-medium hover:bg-surface-hover ${insetFocusRing}`}
                >
                  +{box.hiddenCount} more
                </button>
              </li>
            ),
          )}
        </ul>
      ) : null}
      <DragCopy day={day} hours={hours} minHeight={minHeight} className={hasOwnHours ? "inset-y-0 right-0 left-9" : "inset-0"} />
      <HourSlots hours={hours} dayName={isOneOfMany ? fullDate(day, context) : undefined} focus={focus} onAdd={onAdd} />
      {hasOwnHours
        ? hours.hours.map((hour) => (
            <p
              key={hour.top}
              aria-hidden="true"
              data-own-hour
              style={{ top: hour.top + 3 }}
              className="pointer-events-none absolute left-0.5 w-8 text-[10px] leading-3 text-ink-secondary tabular-nums"
            >
              {hourText(hour, context)}
            </p>
          ))
        : null}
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
