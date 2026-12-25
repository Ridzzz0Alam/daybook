"use client";

import { type CSSProperties, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { LocalDate } from "@/lib/dates/local-date";
import type { DayRange } from "@/modules/tasks/domain/calendar";
import { formatDate } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import { focusRing, insetFocusRing } from "../../shell/styles";
import { daysIn } from "../days/columns";
import type { TaskActions } from "../shared/day-rows";
import { AFTER_REM, monthsOf, type TimelineGroup } from "./timeline";
import { TimelineRow } from "./timeline-row";

/** How many tasks of a list are there at first. */
const FIRST_TASKS = 20;
/** The names of the lists, from 1024px. */
const names = "lg:w-40 lg:shrink-0";
const after = <div aria-hidden="true" style={{ width: `${AFTER_REM}rem` }} className="shrink-0" />;

/** Four weeks across, and a row for each task below its list. It scrolls both ways inside its own area. */
export function TimelineView({
  range: { from, to },
  groups,
  scrolls,
  ...actions
}: Pick<TaskActions, "openId" | "onOpen"> & {
  range: DayRange;
  groups: TimelineGroup[];
  /** A new number scrolls back to where the timeline opened. */
  scrolls: number;
}) {
  const { today } = useDates();
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const days = daysIn({ from, to });
  const column = days.indexOf(today);

  const open = useEffectEvent(() => {
    // Today is the second day that can be seen.
    const left = ((grid.current?.offsetWidth ?? 0) * Math.max(0, column - 1)) / days.length;
    scroller.current?.scrollTo({ top: 0, left, behavior: "instant" });
  });
  useEffect(() => open(), [from, scrolls]);

  return (
    <div
      ref={scroller}
      role="region"
      aria-label="Timeline"
      // So that the arrow keys scroll it.
      tabIndex={0}
      className={`isolate min-h-0 flex-1 scroll-pt-24 overflow-auto lg:scroll-pt-16 lg:scroll-pl-44 ${insetFocusRing}`}
    >
      <div
        // A day is at least 40px wide. From 1024px, the names of the lists come on top of that.
        style={{ "--days": `${days.length * 2.5 + AFTER_REM}rem` } as CSSProperties}
        className="min-w-(--days) lg:min-w-[calc(var(--days)+10rem)]"
      >
        <div aria-hidden="true" className="sticky top-0 z-30 flex border-b border-border-hairline bg-surface-card text-xs">
          <div className={`sticky left-0 z-10 bg-surface-card max-lg:hidden ${names}`} />
          <div ref={grid} className="min-w-0 flex-1">
            <Days days={days} column={column} />
          </div>
          {after}
        </div>
        {groups.map((group) => (
          <Group key={group.listId} {...actions} group={group} count={days.length} column={column} />
        ))}
      </div>
    </div>
  );
}

function Days({ days, column }: { days: LocalDate[]; column: number }) {
  const { locale } = useDates();
  return (
    <>
      <div className="flex h-6 items-end">
        {monthsOf(days).map(({ first, count }) => (
          <p key={first} style={{ width: `${(count * 100) / days.length}%` }} className="min-w-0 font-medium">
            <span className="sticky left-2 inline-block max-w-full truncate px-2 align-bottom lg:left-40">
              {formatDate(first, locale, count < 3 ? { month: "short" } : { month: "long", year: "numeric" })}
            </span>
          </p>
        ))}
      </div>
      <div className="flex h-8 items-center text-center tabular-nums">
        {days.map((day, index) => (
          <p key={day} className="flex-1">
            <span className={`inline-block min-w-6 rounded-md px-1 py-0.5 ${index === column ? "font-semibold ring-1 ring-date-today-ink ring-inset" : ""}`}>
              {Number(day.slice(8))}
            </span>
          </p>
        ))}
      </div>
    </>
  );
}

function Group({
  group: { name, tasks },
  count,
  column,
  ...actions
}: Pick<TaskActions, "openId" | "onOpen"> & {
  group: TimelineGroup;
  /** How many days there are, and which of them is today. */
  count: number;
  column: number;
}) {
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [isOpen, setOpen] = useState(false);
  const shown = isOpen ? tasks : tasks.slice(0, FIRST_TASKS);

  /** The button goes away, so the focus goes to the first task that it brought. */
  function showAll() {
    const rows = list.current?.children.length ?? 0;
    flushSync(() => setOpen(true));
    list.current?.children[rows]?.querySelector("button")?.focus();
  }

  const width = 100 / count;
  return (
    <section aria-labelledby={id} className="border-b border-border-hairline lg:flex">
      {/* From 1024px beside the tasks, and below that a line above them. It stays in view both ways. */}
      <div className={`sticky top-14 z-20 bg-surface-card lg:contents`}>
        <div className={`lg:sticky lg:left-0 lg:z-20 lg:border-r lg:border-border-hairline lg:bg-surface-card ${names}`}>
          <h2 id={id} className="sticky left-0 flex h-9 w-fit max-w-[100vw] items-center gap-1 px-4 text-sm font-semibold lg:top-14 lg:h-8 lg:w-full lg:pr-2 lg:pl-6">
            <span className="truncate">{name}</span>
            <span className="font-normal text-ink-secondary">({tasks.length})</span>
          </h2>
        </div>
      </div>
      <div className="flex min-w-0 flex-1">
        <div
          className="relative min-w-0 flex-1"
          style={{
            backgroundImage: "linear-gradient(to right, var(--border-hairline) 1px, transparent 1px)",
            backgroundSize: `${width}% 100%`,
          }}
        >
          {column >= 0 ? (
            <div
              aria-hidden="true"
              data-today
              style={{ left: `${column * width}%`, width: `${width}%` }}
              className="absolute inset-y-0 bg-surface-active"
            />
          ) : null}
          <ul ref={list} role="list" className="relative">
            {shown.flatMap((task) =>
              task.rows.map((bars, index) => <TimelineRow key={`${task.id} ${index}`} {...actions} bars={bars} count={count} />),
            )}
          </ul>
          {shown.length < tasks.length ? (
            <button
              type="button"
              onClick={showAll}
              className={`sticky left-2 h-11 rounded-lg px-3 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary lg:left-42 lg:h-9 ${focusRing}`}
            >
              Show {tasks.length - shown.length} more
            </button>
          ) : null}
        </div>
        {after}
      </div>
    </section>
  );
}
