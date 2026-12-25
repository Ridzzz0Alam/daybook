"use client";

import { type ReactNode, type RefObject, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { sameDates, type TaskDates } from "@/modules/tasks/domain/schedule";
import { useDates } from "../../dates/dates-provider";
import { useAnnounce } from "../../shell/app-shell";
import { isCompleting } from "../../tasks/store/repeat-state";
import type { StoredTask } from "../../tasks/store/task-state";
import { placeText } from "../calendar-text";
import { DragContext, type Dragged, type Zone } from "./drag-context";
import { isSameTime, movedDates, type Spot } from "./move";
import { canLeave, type Point, scrollAtEdge, spotAt, zoneAround } from "./places";
import { usePointerDrag } from "./use-pointer-drag";

type Grab = { zone: Zone; spot: Spot; start: Point; at: Point };

/**
 * Lets the open tasks in `root` be dragged to where a part of the calendar takes them. `findTask` has the task of a row by
 * its `rowKey`. `onDrop` is only called for other dates than before.
 */
export function CalendarDrag({
  root,
  findTask,
  isOff,
  onDrop,
  children,
}: {
  root: RefObject<HTMLElement | null>;
  findTask: (key: string) => StoredTask | undefined;
  isOff: boolean;
  onDrop: (task: StoredTask, dates: TaskDates, day: LocalDate) => void;
  children: ReactNode;
}) {
  const context = useDates();
  const announce = useAnnounce();
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const grab = useRef<Grab | null>(null);
  const label = useRef<HTMLDivElement>(null);

  function overAt(task: StoredTask, { zone, spot, at }: Grab): Dragged["over"] {
    const found = root.current && spotAt(root.current, zone, at);
    const dates = found && movedDates(task, spot, found.spot, context.timeZone);
    return dates && { ...found, dates };
  }

  function placeLabel() {
    const at = grab.current?.at;
    if (!at || !label.current) return;
    const { offsetWidth: width, offsetHeight: height } = label.current;
    const left = Math.min(Math.max(at.x - width / 2, 4), window.innerWidth - width - 4);
    // Above the pointer, where a finger does not cover it.
    label.current.style.transform = `translate(${left}px, ${Math.max(at.y - height - 28, 4)}px)`;
  }
  useLayoutEffect(placeLabel);

  function update() {
    placeLabel();
    if (!dragged || !grab.current) return;
    const over = overAt(dragged.task, grab.current);
    const before = dragged.over;
    const isSame = over && before ? over.zone === before.zone && over.spot.day === before.spot.day && sameDates(over.dates, before.dates) : over === before;
    if (!isSame) setDragged({ task: dragged.task, over });
  }
  const handleScroll = useEffectEvent(update);

  usePointerDrag(root, {
    onStart(row, start) {
      const task = findTask(row.dataset.row ?? "");
      const zone = zoneAround(row);
      const found = zone && root.current && spotAt(root.current, zone, start);
      // A subtask has no dates of its own.
      if (isOff || !task || task.completedAt || task.parentId || isCompleting(task) || !found || !root.current) return false;
      if (!canLeave(root.current, zone, found.spot.day)) return false;
      grab.current = { zone, spot: found.spot, start, at: start };
      setDragged({ task, over: overAt(task, grab.current) });
      return true;
    },
    onMove(at) {
      if (grab.current) grab.current.at = at;
      update();
    },
    onEnd(isDropped) {
      const now = grab.current;
      grab.current = null;
      setDragged(null);
      if (!dragged || !now) return;
      const { task } = dragged;
      const over = isDropped ? overAt(task, now) : null;
      if (!over) return announce("Not moved.");
      if (!isSameTime(task, over.dates)) onDrop(task, over.dates, over.spot.day);
    },
  });

  const isDragging = dragged !== null;
  useEffect(() => {
    if (!isDragging) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function next(time) {
      const now = grab.current;
      const seconds = Math.min(Math.max(time - last, 0) / 1000, 0.05);
      last = time;
      if (now?.zone === "hours" && root.current && scrollAtEdge(root.current, now.at, now.start, seconds)) handleScroll();
      frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [isDragging, root]);

  return (
    <DragContext value={dragged}>
      {children}
      {dragged && dragged.over?.zone !== "hours" ? (
        <div
          ref={label}
          aria-hidden="true"
          data-drag-label
          className="pointer-events-none fixed top-0 left-0 z-50 max-w-60 rounded-lg bg-toast-bg px-3 py-2 text-xs text-toast-ink shadow-xl"
        >
          <p className="truncate font-medium">{dragged.task.title}</p>
          <p className="tabular-nums">{dragged.over ? placeText(dragged.over.dates, context) : "Not moved"}</p>
        </div>
      ) : null}
    </DragContext>
  );
}
