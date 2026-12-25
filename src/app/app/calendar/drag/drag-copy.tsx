"use client";

import type { LocalDate } from "@/lib/dates/local-date";
import { daysOf } from "@/modules/tasks/domain/calendar";
import { useDates } from "../../dates/dates-provider";
import { timeOnDay } from "../calendar-text";
import { type DayHours, placeTasks } from "../days/day-hours";
import { taskLook } from "../shared/task-look";
import { useDrag } from "./drag-context";

/** The dragged task in the hours of a day, where it would be. Over midnight, both days have a part of it. */
export function DragCopy({ day, hours, minHeight, className }: { day: LocalDate; hours: DayHours; minHeight: number; className: string }) {
  const context = useDates();
  const { inHours: task } = useDrag();
  const days = task && daysOf(task, context.timeZone);
  if (!days || days.from > day || days.to < day) return null;
  const [box] = placeTasks([task], hours, { minHeight, maxColumns: 1 });
  if (!box) return null;
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute z-30 ${className}`}>
      <div
        data-drag-copy
        style={{ top: box.top, height: box.height }}
        className={`absolute inset-x-px overflow-hidden rounded-lg px-1 py-0.5 text-xs leading-4 shadow-xl ring-2 ring-focus-ring ${taskLook(task, false)}`}
      >
        <p className="truncate font-medium">{task.title}</p>
        <p className="truncate tabular-nums">{timeOnDay(task, day, context).text}</p>
      </div>
    </div>
  );
}
