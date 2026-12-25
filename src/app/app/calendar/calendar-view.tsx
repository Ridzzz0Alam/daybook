"use client";

import { useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { LocalDate } from "@/lib/dates/local-date";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { tasksByDay } from "@/modules/tasks/domain/calendar";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import { useDates } from "../dates/dates-provider";
import type { TypedDate } from "../dates/typed-date";
import { useAnnounce } from "../shell/app-shell";
import { useMedia, WIDE } from "../shell/use-media";
import { Failures } from "../tasks/failures";
import { findListIn } from "../tasks/task-parts";
import { rowKey } from "../tasks/store/repeat-state";
import type { StoredTask } from "../tasks/store/task-state";
import { useKnownTasks } from "../tasks/store/tasks-provider";
import { useTaskPage } from "../tasks/use-task-page";
import { CalendarAddModal } from "./shared/add-modal";
import { type Address, moreDays, PERIOD_DAYS, periodOf } from "./address";
import { agendaOf } from "./agenda/agenda";
import { AgendaView, EmptyAgenda, LoadMore } from "./agenda/agenda-view";
import { agendaWidth, SKELETONS } from "./calendar-frame";
import { announcement, rangeTitle } from "./calendar-text";
import { CalendarToolbar } from "./calendar-toolbar";
import { dayWhileLoading } from "./days/columns";
import { DayTasksModal } from "./month/day-tasks-modal";
import { DayView } from "./days/day-view";
import { DaysView } from "./days/days-view";
import { CalendarDrag } from "./drag/calendar-drag";
import { type Held, useDrop, withHeld } from "./drag/use-drop";
import { withLaterOccurrences } from "./shared/later-rows";
import { LoadError } from "./shared/load-error";
import { MonthView } from "./month/month-view";
import { useCalendar } from "./use-calendar";
import { useCalendarAddress } from "./use-calendar-address";
import { useSlow } from "./shared/use-slow";

const SCOPE = "calendar";

/** The calendar: the tasks of a period from every list, and the open task beside them (over them on small screens). */
export function CalendarView({ overview, tags, version }: { overview: ListOverview; tags: Tag[]; version: string }) {
  const known = useKnownTasks();
  const context = useDates();
  const { today, timeZone, weekStart } = context;
  const announce = useAnnounce();
  const titleId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const isWide = useMedia(WIDE, true);
  const { view, date, go, walkTo } = useCalendarAddress();
  const day = date ?? today;

  /** It belongs to the date in the address: another one starts with 30 days again. */
  const [length, setLength] = useState({ date, days: PERIOD_DAYS });
  const days = length.date === date ? length.days : PERIOD_DAYS;
  const period = periodOf(view, day, { days, weekStart });
  const longer = view === "agenda" ? moreDays(day, days) : null;
  const { status, isLoaded, loaded, again } = useCalendar(period, view, today, version);
  const last = loaded?.view === view ? loaded.range : null;
  /** The agenda has the beginning of what was asked for, and the rest is on its way or failed. */
  const isExtending = view === "agenda" && !isLoaded && last?.from === period.from;
  /**
   * The days on the page: those asked for or, until they are there, the ones from before. A month is there at once, without
   * its tasks, because the focus goes from day to day in it. `null` until there is something.
   */
  const shown = isLoaded || (view === "month" && loaded) ? period : last;
  const isSlow = useSlow(status === "loading" && shown !== null && !isExtending);

  /** A dragged task that repeats, while it is not known which of its dates move. */
  const [held, setHeld] = useState<Held | null>(null);

  const minute = context.now.getTime();
  const { from: shownFrom, to: shownTo } = shown ?? {};
  const agenda = useMemo(() => {
    if (!shownFrom || !shownTo) return { overdue: [], days: [] };
    const range = { from: shownFrom, to: shownTo };
    const tasks = withHeld(withLaterOccurrences(known.tasks.values(), range, { today, timeZone }), held);
    if (view === "agenda") return agendaOf(tasks, range, { now: new Date(minute), today, timeZone });
    return { overdue: [], days: tasksByDay(tasks, range, timeZone) };
  }, [known.tasks, held, shownFrom, shownTo, view, minute, today, timeZone]);
  const byDay = useMemo(() => new Map(agenda.days.map(({ day: on, tasks }) => [on, tasks])), [agenda]);
  // A month is empty until all of its tasks are there: with only some of them, a day would look complete.
  const tasksOn = (on: LocalDate) => (view === "month" && !isLoaded ? [] : (byDay.get(on) ?? []));
  /** On a narrow screen, a month and a week have the tasks of one day. A week from before has the same weekday. */
  const chosen = isWide ? null : view === "month" ? day : view === "week" && shown ? dayWhileLoading(day, period, shown) : null;
  const rows = chosen ? tasksOn(chosen) : [...new Set([...agenda.overdue, ...agenda.days.flatMap(({ tasks }) => tasks)])];

  const page = useTaskPage({ view: known, scope: SCOPE, overview, tags, rows });
  const { root, heading, openRowId, isCovered, openRow, focusRow, leaveRow, passRow, changes, actionsFor, panels } = page;

  const { drop, question } = useDrop(changes, { scope: SCOPE, onHold: setHeld, onFocus: focusMoved });

  /** The dates of the task that is being added. */
  const [adding, setAdding] = useState<TaskDates | null>(null);
  /** The day whose tasks are in a dialog, or only some of them. */
  const [listed, setListed] = useState<{ day: LocalDate; rows?: string[]; place?: string } | null>(null);
  const place = `${view} ${period.from} ${date}`;
  // Back leads to another view or other days, so the dialog closes. Its place is known only here: a click on a day of the
  // month first goes to that day, and then opens it.
  if (listed && listed.place !== place) setListed(listed.place ? null : { ...listed, place });
  const listedDay = listed?.place === place ? listed.day : null;
  const [scrolls, setScrolls] = useState(0);

  const title = rangeTitle(view, day, period, context);
  const spoken = shown && rangeTitle(view, view === "month" ? day : shown.from, shown, context);
  const lastSaid = useRef<{ view: Address["view"]; from: LocalDate } | null>(null);
  const handleNewRange = useEffectEvent(() => {
    if (!spoken || !shown) return;
    const before = lastSaid.current;
    lastSaid.current = { view, from: shown.from };
    if (!before) return;
    announce(announcement(view, spoken, before.view !== view));
    if (before.view !== view || before.from !== shown.from) scroller.current?.scrollTo({ top: 0 });
    // What had the focus went away with the days from before.
    if (document.activeElement === document.body) heading.current?.focus();
  });
  const saidKey = spoken && `${view} ${spoken.spoken}`;
  useEffect(() => handleNewRange(), [saidKey]);

  function moveTo(next: LocalDate | null) {
    if (next === null) {
      setScrolls(scrolls + 1);
      scroller.current?.scrollTo({ top: 0 });
    }
    go({ date: next });
  }

  const addOn = (on: LocalDate) => setAdding({ ...NO_DATES, dueDate: on });

  /** The dialog gives the focus back to its button. If that is gone, because there are tasks now, the heading takes it. */
  function add(dates: TaskDates, listId: string, text: string, typed: TypedDate | null) {
    flushSync(() => {
      setAdding(null);
      changes.addTask(listId, text, typed, { dates });
    });
    announce(`Added “${typed?.title ?? text}”.`);
    if (document.activeElement === document.body) heading.current?.focus();
  }

  /** The focus goes to a task that was dragged, to the button that hides it, or to its day above the hours. */
  function focusMoved({ id, key }: { id: string; key?: string }, on: LocalDate) {
    const others = [`[data-day="${on}"] [data-more-of~="${id}"]`, `[data-more="${on}"]`, `button[data-day="${on}"]`];
    const other = others.map((each) => root.current?.querySelector<HTMLElement>(each)).find(Boolean);
    focusRow([key ?? id], "title", other);
  }

  /** A completed task stays where it is. One that is overdue once it is open again goes up, and the focus with it. */
  function toggle(task: StoredTask, completed: boolean) {
    if (completed && isRepeating(task)) return passRow(task, rows, "checkbox", () => changes.completeOccurrence(task));
    flushSync(() => void changes.setCompleted(task, completed));
    if (document.activeElement === document.body) focusRow([task.id], "checkbox");
  }

  const actions = {
    tags,
    listNameOf: (task: StoredTask) => findListIn(overview, task.listId)?.name,
    openId: openRowId,
    actionsFor,
    onOpen: openRow,
    onToggle: toggle,
  };

  const hasFailed = status === "failed" && !isExtending;
  // The days from before are not those that the heading names.
  const isHidden = !shown || (hasFailed && shown.from !== period.from);

  return (
    <div ref={root} className="flex h-[calc(100dvh-3.5rem)] lg:h-full">
      <div inert={isCovered} className="flex min-w-0 flex-1 flex-col">
        <CalendarToolbar
          titleId={titleId}
          title={title}
          headingRef={heading}
          isSlow={isSlow}
          view={view}
          day={day}
          onMove={moveTo}
          onView={(next) => go({ view: next })}
          onAdd={() => addOn(day)}
        />
        <div className="px-4 sm:px-6">
          <Failures failures={known.failures} scope={SCOPE} />
        </div>
        <div
          ref={scroller}
          aria-busy={status === "loading" ? "true" : undefined}
          className={`min-h-0 flex-1 ${view === "agenda" || view === "month" ? "overflow-y-auto" : "flex flex-col"}`}
        >
          {hasFailed ? (
            <LoadError
              onRetry={() => {
                // The button is about to go.
                heading.current?.focus();
                again();
              }}
            />
          ) : null}
          {!shown && !hasFailed ? (
            <div className={view === "agenda" ? agendaWidth : "h-full"}>{SKELETONS[view]}</div>
          ) : null}
          <CalendarDrag
            root={scroller}
            findTask={(key) => rows.find((task) => rowKey(task) === key)}
            isOff={held !== null}
            onDrop={drop}
          >
            {isHidden ? null : view === "month" ? (
              <MonthView
                {...actions}
                day={day}
                titleId={titleId}
                tasksOn={tasksOn}
                isKnown={isLoaded}
                isWide={isWide}
                onWalk={walkTo}
                onList={(on) => setListed({ day: on })}
                onAdd={addOn}
                onOpenDay={(on) => go({ view: "day", date: on })}
              />
            ) : view === "day" ? (
              <DayView
                {...actions}
                key={shown.from}
                day={shown.from}
                tasks={tasksOn(shown.from)}
                scrolls={scrolls}
                onAdd={setAdding}
                onList={(tasks) => setListed({ day: shown.from, rows: tasks.map(rowKey) })}
              />
            ) : view !== "agenda" ? (
              <DaysView
                {...actions}
                key={`${view} ${shown.from}`}
                range={shown}
                chosen={chosen}
                tasksOn={tasksOn}
                scrolls={scrolls}
                // While another week is on its way, a day of the one from before stands for the same weekday there.
                onWalk={(on) => walkTo(dayWhileLoading(on, shown, period))}
                onAdd={setAdding}
                onList={(on, tasks) => setListed({ day: on, rows: tasks?.map(rowKey) })}
                onOpenDay={(on) => go({ view: "day", date: on })}
              />
            ) : (
              <div className={agendaWidth}>
                {rows.length === 0 ? (
                  <EmptyAgenda onAdd={() => addOn(day)} />
                ) : (
                  <AgendaView
                    {...actions}
                    agenda={agenda}
                    onAdd={addOn}
                    onToggleOverdue={(task, completed) =>
                      isRepeating(task)
                        ? toggle(task, completed)
                        : leaveRow(task, agenda.overdue, "checkbox", () => void changes.setCompleted(task, completed))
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
              </div>
            )}
          </CalendarDrag>
        </div>
      </div>
      {panels}
      {question}
      {listed && listedDay ? (
        <DayTasksModal
          {...actions}
          day={listedDay}
          tasks={tasksOn(listedDay).filter((task) => !listed.rows || listed.rows.includes(rowKey(task)))}
          status={isLoaded ? "ready" : status}
          failures={<Failures failures={known.failures} scope={SCOPE} />}
          onClose={() => setListed(null)}
          isPart={listed.rows !== undefined}
          onOpenDay={() => {
            setListed(null);
            go({ view: "day", date: listedDay });
          }}
          onAdd={() => {
            setListed(null);
            addOn(listedDay);
          }}
        />
      ) : null}
      {adding ? (
        <CalendarAddModal
          dates={adding}
          overview={overview}
          onAdd={(listId, text, typed) => add(adding, listId, text, typed)}
          onClose={() => setAdding(null)}
        />
      ) : null}
    </div>
  );
}
