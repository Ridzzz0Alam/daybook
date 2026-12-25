"use client";

import type { LocalDate } from "@/lib/dates/local-date";
import type { DayRange } from "@/modules/tasks/domain/calendar";
import { daysIn } from "./columns";
import { DayColumns, type DaysActions } from "./day-columns";
import { DayView } from "./day-view";
import { WeekDays } from "./week-days";

/** A week or three days with their hours. `chosen` is for a week on a narrow screen: then only that day has its hours. */
export function DaysView({
  range,
  chosen,
  onWalk,
  onOpenDay,
  ...props
}: DaysActions & {
  range: DayRange;
  chosen: LocalDate | null;
  /** Chooses another day of the week. */
  onWalk: (day: LocalDate) => void;
  onOpenDay: (day: LocalDate) => void;
}) {
  if (!chosen) return <DayColumns {...props} range={range} onOpenDay={onOpenDay} />;
  const { tasksOn, onList, ...actions } = props;
  return (
    <>
      <WeekDays days={daysIn(range)} chosen={chosen} tasksOn={tasksOn} onWalk={onWalk} />
      <DayView
        {...actions}
        key={chosen}
        day={chosen}
        tasks={tasksOn(chosen)}
        onList={(tasks) => onList(chosen, tasks)}
      />
    </>
  );
}
