import { describe, expect, it } from "vitest";
import { tasksByDay } from "@/modules/tasks/domain/calendar";
import { allDay, BUDAPEST, on, over, stored } from "@/modules/tasks/domain/repeat-test-data";
import { rowKey } from "../../tasks/store/repeat-state";
import { row } from "../../tasks/store/test-tasks";
import { withLaterOccurrences } from "./later-rows";
import { weekSlots } from "../month/month-slots";

const context = { today: on(3), timeZone: BUDAPEST };
const range = { from: on(1), to: on(14) };
const daily = (extra = {}) =>
  row("r", {
    ...allDay(on(4)),
    occurrenceDate: on(4),
    completedSubtaskCount: 1,
    repeat: stored("FREQ=DAILY", { repeatsFrom: on(4), occurrenceDate: on(4), touched: [over(on(6))] }),
    ...extra,
  });

describe("later occurrences in the calendar", () => {
  it("are rows of their own, after the task itself", () => {
    const rows = withLaterOccurrences([row("a"), daily()], { from: on(4), to: on(8) }, context);
    expect(rows.map((task) => [task.id, task.dueDate, task.isLater ?? false])).toEqual([
      ["a", null, false],
      ["r", on(4), false],
      ["r", on(5), true],
      ["r", on(7), true],
      ["r", on(8), true],
    ]);
    expect(rows[2]).toMatchObject({ occurrenceDate: on(5), completedSubtaskCount: 0 });
    expect(new Set(rows.map(rowKey)).size).toBe(rows.length);
  });

  it("are there from today on, and only while the task repeats", () => {
    const missed = daily({ ...allDay(on(1)), occurrenceDate: on(1), repeat: stored("FREQ=DAILY") });
    expect(withLaterOccurrences([missed], { from: on(1), to: on(5) }, context).map(({ dueDate }) => dueDate)).toEqual([
      on(1),
      on(3),
      on(4),
      on(5),
    ]);
    expect(withLaterOccurrences([daily({ completedAt: new Date() })], range, context)).toHaveLength(1);
    expect(withLaterOccurrences([daily({ repeat: undefined })], range, context)).toHaveLength(1);
  });

  it("keep the row of one that was completed", () => {
    const [, open] = withLaterOccurrences([daily()], { from: on(4), to: on(5) }, context);
    const completed = row("copy", { ...allDay(on(5)), occurrenceDate: on(5), repeatOf: "r", completedAt: new Date() });
    expect(open && rowKey(open)).toBe(rowKey(completed));
  });

  it("are a bar for each day in the month, not one long bar", () => {
    const week = [1, 2, 3, 4, 5, 6, 7].map(on);
    const days = new Map(
      tasksByDay(withLaterOccurrences([daily()], range, context), range, BUDAPEST).map(({ day, tasks }) => [day, tasks]),
    );
    const { bars } = weekSlots(week, (day) => days.get(day) ?? [], BUDAPEST);
    expect(bars.map(({ column, span }) => [column, span])).toEqual([[3, 1], [4, 1], [6, 1]]);
  });
});
