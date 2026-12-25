import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { tasksByDay } from "@/modules/tasks/domain/calendar";
import type { StoredTask } from "../../tasks/store/task-state";
import { row } from "../../tasks/store/test-tasks";
import { weekSlots } from "./month-slots";

const BUDAPEST = "Europe/Budapest";
/** Monday, 1 March 2027. */
const WEEK = Array.from({ length: 7 }, (_, index) => addDays("2027-03-01", index));

function slots(tasks: StoredTask[], week: (string | null)[] = WEEK) {
  const byDay = new Map(
    tasksByDay(tasks, { from: "2027-01-01", to: "2027-12-31" }, BUDAPEST).map(({ day, tasks: onDay }) => [day, onDay]),
  );
  return weekSlots(week, (day) => byDay.get(day) ?? [], BUDAPEST);
}

/** "a: 1-3 row 0", with "<" and ">" where the task goes on before and after the bar. */
const show = (tasks: StoredTask[], week?: (string | null)[]) => {
  const { bars, hidden } = slots(tasks, week);
  return {
    bars: bars.map(
      ({ task, column, span, row: line, startsBefore, endsAfter }) =>
        `${task.id}: ${startsBefore ? "<" : ""}${column}-${column + span - 1}${endsAfter ? ">" : ""} row ${line}`,
    ),
    hidden: hidden.join(""),
  };
};

const span = (id: string, startDate: string, dueDate: string) => row(id, { startDate, dueDate });
const single = (id: string, dueDate: string) => row(id, { dueDate });

describe("the tasks of a week in a month", () => {
  it("are bars over their days, which go on in the next week", () => {
    const trip = span("trip", "2027-03-05", "2027-03-09");
    expect(show([trip])).toEqual({ bars: ["trip: 4-6> row 0"], hidden: "0000000" });
    expect(show([trip], WEEK.map((day) => addDays(day, 7)))).toEqual({ bars: ["trip: <0-1 row 0"], hidden: "0000000" });
    expect(show([span("long", "2027-02-01", "2027-05-01")]).bars).toEqual(["long: <0-6> row 0"]);
  });

  it("have the longer ones on top, also above all-day tasks and when they are timed", () => {
    const night = row("night", {
      startAt: new Date("2027-03-02T21:00:00Z"),
      dueAt: new Date("2027-03-03T01:00:00Z"),
      timeZone: BUDAPEST,
    });
    expect(show([single("all day", "2027-03-02"), night]).bars).toEqual(["night: 1-2 row 0", "all day: 1-1 row 1"]);
  });

  it("do not take the day that begins just as they are due", () => {
    const evening = row("evening", {
      startAt: new Date("2027-03-02T21:00:00Z"),
      dueAt: new Date("2027-03-02T23:00:00Z"),
      timeZone: BUDAPEST,
    });
    expect(show([evening]).bars).toEqual(["evening: 1-1 row 0"]);
  });

  it("use a row again as soon as it is free", () => {
    expect(
      show([span("a", "2027-03-01", "2027-03-03"), span("b", "2027-03-02", "2027-03-06"), single("c", "2027-03-04")]).bars,
    ).toEqual(["a: 0-2 row 0", "b: 1-5 row 1", "c: 3-3 row 0"]);
  });

  it("are all there up to three, and with more there are two and the number of the others", () => {
    const day = "2027-03-03";
    const three = ["a", "b", "c"].map((id) => single(id, day));
    expect(show(three)).toEqual({ bars: ["a: 2-2 row 0", "b: 2-2 row 1", "c: 2-2 row 2"], hidden: "0000000" });
    expect(show([...three, single("d", day)])).toEqual({ bars: ["a: 2-2 row 0", "b: 2-2 row 1"], hidden: "0020000" });
  });

  it("break a bar only on a day that is too full for it", () => {
    const bars = [
      span("a", "2027-03-01", "2027-03-05"),
      span("b", "2027-03-01", "2027-03-05"),
      span("c", "2027-03-01", "2027-03-05"),
      single("d", "2027-03-03"),
    ];
    expect(show(bars)).toEqual({
      bars: ["a: 0-4 row 0", "b: 0-4 row 1", "c: 0-1> row 2", "c: <3-4 row 2"],
      hidden: "0020000",
    });
  });

  it("leave days out that no task can have", () => {
    expect(show([single("a", "2027-03-03")], [null, null, ...WEEK.slice(2)])).toEqual({
      bars: ["a: 2-2 row 0"],
      hidden: "0000000",
    });
  });

  it("are each shown or counted once on each of their days, and never on top of each other", () => {
    const anyTask = fc.record({ start: fc.integer({ min: -3, max: 9 }), length: fc.integer({ min: 0, max: 9 }) });
    fc.assert(
      fc.property(fc.array(anyTask, { maxLength: 12 }), (shapes) => {
        const tasks = shapes.map(({ start, length }, index) =>
          span(`t${index}`, addDays("2027-03-01", start), addDays("2027-03-01", start + length)),
        );
        const { bars, hidden } = slots(tasks);
        WEEK.forEach((day, index) => {
          const total = tasks.filter(({ startDate, dueDate }) => startDate! <= day && dueDate! >= day).length;
          const shown = bars.filter(({ column, span: days }) => column <= index && index < column + days);
          expect(shown).toHaveLength(total > 3 ? 2 : total);
          expect(hidden[index]).toBe(total - shown.length);
          expect(new Set(shown.map((bar) => bar.row)).size).toBe(shown.length);
          expect(new Set(shown.map((bar) => bar.task.id)).size).toBe(shown.length);
          expect(shown.every((bar) => bar.row < (total > 3 ? 2 : 3))).toBe(true);
        });
      }),
    );
  });
});
