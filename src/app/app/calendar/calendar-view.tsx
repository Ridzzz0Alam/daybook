"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { LocalDate } from "@/lib/dates/local-date";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { useDates } from "../dates/dates-provider";
import { useAnnounce } from "../shell/app-shell";
import { busyStyle, secondaryButton } from "../shell/styles";
import { changeAddress } from "../tasks/address";
import { Failures } from "../tasks/failures";
import type { StoredTask } from "../tasks/task-state";
import { useKnownTasks } from "../tasks/tasks-provider";
import { useTaskPage } from "../tasks/use-task-page";
import { moreDays, PERIOD_DAYS, periodFrom, readAddress } from "./address";
import { agendaOf } from "./agenda";
import { AgendaView } from "./agenda-view";
import { AgendaSkeleton, agendaWidth, CalendarHeader } from "./calendar-frame";
import { fullRangeText, rangeText } from "./calendar-text";
import { DateNavigation } from "./date-navigation";
import { useCalendar } from "./use-calendar";

const SCOPE = "calendar";
const SLOW_MS = 400;

/** True once `isOn` has been true for a moment, so that a quick answer shows no message. */
function useSlow(isOn: boolean): boolean {
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    if (!isOn) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [isOn]);
  return isOn && isSlow;
}

/** The calendar: the tasks of a period from every list, and the open task beside them (over them on small screens). */
export function CalendarView({ overview, tags, version }: { overview: ListOverview; tags: Tag[]; version: string }) {
  const view = useKnownTasks();
  const context = useDates();
  const { today, timeZone } = context;
  const announce = useAnnounce();
  const scroller = useRef<HTMLDivElement>(null);

  const { date, wrong } = readAddress(useSearchParams());
  const wrongNames = wrong.join(" ");
  useEffect(() => {
    if (!wrongNames) return;
    changeAddress(Object.fromEntries(wrongNames.split(" ").map((name) => [name, null])), "replaceState");
  }, [wrongNames]);

  /** It belongs to the date in the address: another one starts with 30 days again. */
  const [length, setLength] = useState({ date, days: PERIOD_DAYS });
  const days = length.date === date ? length.days : PERIOD_DAYS;
  const from = date ?? today;
  const period = periodFrom(from, days);
  const longer = moreDays(from, days);
  const { status, shown, isExtending, again } = useCalendar(period, today, version);
  const isSlow = useSlow(status === "loading" && shown !== null && !isExtending);

  const minute = context.now.getTime();
  const shownFrom = shown?.from;
  const shownTo = shown?.to;
  const agenda = useMemo(
    () =>
      shownFrom && shownTo
        ? agendaOf(view.tasks.values(), { from: shownFrom, to: shownTo }, { now: new Date(minute), today, timeZone })
        : { overdue: [], days: [] },
    [view.tasks, shownFrom, shownTo, minute, today, timeZone],
  );
  const rows = [...new Set([...agenda.overdue, ...agenda.days.flatMap(({ tasks }) => tasks)])];
  const page = useTaskPage({ view, scope: SCOPE, overview, tags, rows });
  const { root, heading, openId, isCovered, openRow, focusRow, leaveRow, changes, actionsFor, panels } = page;

  const shownKey = shown ? `${shown.from} ${shown.to}` : null;
  const lastShown = useRef(shown);
  const handleNewRange = useEffectEvent(() => {
    const last = lastShown.current;
    lastShown.current = shown;
    if (!last || !shown) return;
    announce(`${fullRangeText(shown, context)}.`);
    if (last.from !== shown.from) scroller.current?.scrollTo({ top: 0 });
    // What had the focus went away with the days from before.
    if (document.activeElement === document.body) heading.current?.focus();
  });
  useEffect(() => handleNewRange(), [shownKey]);

  function moveTo(next: LocalDate | null) {
    if (next !== date) changeAddress({ view: "agenda", date: next }, "pushState");
    else scroller.current?.scrollTo({ top: 0 });
  }

  /** A completed task stays where it is. One that is overdue once it is open again goes up, and the focus with it. */
  function toggle(task: StoredTask, completed: boolean) {
    flushSync(() => changes.setCompleted(task, completed));
    if (document.activeElement === document.body) focusRow([task.id], "checkbox");
  }

  const hasFailed = status === "failed" && !isExtending;
  // The days from before are not those that the heading names.
  const isHidden = !shown || (hasFailed && shown.from !== from);

  return (
    <div ref={root} className="flex h-[calc(100dvh-3.5rem)] lg:h-full">
      <div inert={isCovered} className="flex min-w-0 flex-1 flex-col">
        <CalendarHeader>
          {/* The server may know other short names of months than the browser. Then the server's stay. */}
          <h1
            ref={heading}
            tabIndex={-1}
            suppressHydrationWarning
            className="line-clamp-2 min-w-0 text-base leading-tight font-semibold tracking-tight outline-none sm:text-xl"
          >
            {rangeText(period, context)}
          </h1>
          <p role="status" className="shrink-0 text-xs text-ink-secondary">
            {isSlow ? "Loading…" : ""}
          </p>
          <DateNavigation from={from} onMove={moveTo} />
        </CalendarHeader>
        <div className="px-4 sm:px-6">
          <Failures failures={view.failures} scope={SCOPE} />
        </div>
        <div
          ref={scroller}
          aria-busy={status === "loading" ? "true" : undefined}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className={agendaWidth}>
            {hasFailed ? (
              <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-8 text-sm text-danger-ink">
                Could not load calendar tasks. Please try again.
                <button
                  type="button"
                  onClick={() => {
                    // The button is about to go.
                    heading.current?.focus();
                    again();
                  }}
                  className={`${secondaryButton} text-ink-primary`}
                >
                  Try again
                </button>
              </div>
            ) : null}
            {!shown && !hasFailed ? <AgendaSkeleton /> : null}
            {isHidden ? null : (
              <>
                {rows.length === 0 ? (
                  <div className="py-16 text-center text-sm">
                    <p>No tasks scheduled in this range.</p>
                    <p className="mt-1 text-ink-secondary">Move to another date.</p>
                  </div>
                ) : (
                  <AgendaView
                    agenda={agenda}
                    overview={overview}
                    tags={tags}
                    openId={openId}
                    actionsFor={actionsFor}
                    onOpen={openRow}
                    onToggle={toggle}
                    onToggleOverdue={(task, completed) =>
                      leaveRow(task, agenda.overdue, "checkbox", () => changes.setCompleted(task, completed))
                    }
                  />
                )}
                {isExtending || longer ? (
                  <LoadMore
                    status={isExtending ? status : "ready"}
                    onLoad={() => {
                      if (isExtending) again();
                      else if (longer) setLength({ date, days: longer });
                    }}
                  />
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>
      {panels}
    </div>
  );
}

/** One button in all its states, so that it keeps the focus. */
function LoadMore({ status, onLoad }: { status: "loading" | "ready" | "failed"; onLoad: () => void }) {
  const isLoading = status === "loading";
  const label = { loading: "Loading more days…", ready: `Load ${PERIOD_DAYS} more days`, failed: "Try again" }[status];
  return (
    <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
      {status === "failed" ? (
        <p role="alert" className="text-danger-ink">
          Could not load more days.
        </p>
      ) : null}
      <button
        type="button"
        aria-disabled={isLoading ? "true" : undefined}
        aria-busy={isLoading ? "true" : undefined}
        onClick={() => {
          if (!isLoading) onLoad();
        }}
        className={`${secondaryButton} ${busyStyle}`}
      >
        {label}
      </button>
    </div>
  );
}
