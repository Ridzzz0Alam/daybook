import { expect, it } from "vitest";
import { row } from "../../tasks/store/test-tasks";
import { agendaOf } from "./agenda";

const clock = { now: new Date("2027-03-04T11:00:00Z"), today: "2027-03-04", timeZone: "Europe/Budapest" };
const done = { completedAt: clock.now };
const timed = (id: string, dueAt: string, extra = {}) =>
  row(id, { dueAt: new Date(dueAt), timeZone: "Europe/Budapest", ...extra });

const tasks = [
  row("old", { dueDate: "2027-01-05" }),
  row("trip", { startDate: "2027-03-03", dueDate: "2027-03-05" }),
  row("late", { startDate: "2027-03-02", dueDate: "2027-03-03" }),
  row("late done", { dueDate: "2027-03-03", ...done }),
  timed("morning", "2027-03-04T08:00:00Z"),
  timed("morning done", "2027-03-04T08:00:00Z", done),
  timed("evening", "2027-03-04T18:00:00Z"),
  row("april", { dueDate: "2027-04-03" }),
  row("undated"),
];

const show = (from: string, to: string) => {
  const { overdue, days } = agendaOf(tasks, { from, to }, clock);
  return {
    overdue: overdue.map(({ id }) => id),
    days: days.map(({ day, tasks: onDay }) => `${day}: ${onDay.map(({ id }) => id).join(", ")}`),
  };
};

it("has what is overdue first, and only there", () => {
  expect(show("2027-03-04", "2027-04-02")).toEqual({
    overdue: ["old", "late", "morning"],
    days: ["2027-03-04: trip, morning done, evening", "2027-03-05: trip"],
  });
});

it("has it also when it starts earlier, and not when it starts after today", () => {
  expect(show("2027-03-01", "2027-03-03")).toEqual({
    overdue: ["old", "late", "morning"],
    days: ["2027-03-03: trip, late done"],
  });
  expect(show("2027-03-05", "2027-04-03")).toEqual({
    overdue: [],
    days: ["2027-03-05: trip", "2027-04-03: april"],
  });
});
