import { createContext, useContext } from "react";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import { rowKey } from "../../tasks/store/repeat-state";
import type { StoredTask } from "../../tasks/store/task-state";
import type { Spot } from "./move";

/**
 * A part of the calendar that takes tasks, in `data-drop`, with its day in `data-day`. Hours and all-day tasks do not take
 * each other's tasks. A `day` takes both.
 */
export type Zone = "hours" | "all-day" | "day";

export type Dragged = {
  task: StoredTask;
  /** Where the pointer is, and the dates that the task would get there. `null` where it would go back. */
  over: { zone: Zone; spot: Spot; dates: TaskDates } | null;
};

export const DragContext = createContext<Dragged | null>(null);

/** What the parts of the calendar show while a task is dragged. */
export function useDrag() {
  const dragged = useContext(DragContext);
  const over = dragged?.over;
  return {
    isDragging: dragged !== null,
    /** For the task that is dragged. It stays where it was. */
    lookOf: (task: StoredTask) => (dragged && rowKey(dragged.task) === rowKey(task) ? "opacity-50" : ""),
    isTarget: (zone: Zone, day: string) => over?.zone === zone && over.spot.day === day,
    /** The task as it would be in the hours. */
    inHours: dragged && over?.zone === "hours" ? { ...dragged.task, ...over.dates } : null,
  };
}

/** Holding a task must not select its text, or open the menu of the browser. */
export const draggable = "select-none [-webkit-touch-callout:none]";
