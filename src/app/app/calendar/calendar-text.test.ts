import { describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates/zoned";
import { row } from "../tasks/store/test-tasks";
import type { CalendarViewName } from "./address";
import {
  barDates,
  announcement,
  continuesText,
  dayHeading,
  dayNumber,
  describeTask,
  fullRangeText,
  hourText,
  placeText,
  rangeText,
  rangeTitle,
  taskCount,
  taskOnDay,
  timeOnDay,
} from "./calendar-text";
import { hoursOf } from "./days/day-hours";

const BUDAPEST = "Europe/Budapest";
const at = (text: string) => {
  const [date = "", time = ""] = text.split(" ");
  return localToInstant({ date, time }, BUDAPEST).instant;
};
const context = { now: at("2027-03-04 12:00"), timeZone: BUDAPEST, weekStart: 1, locale: "en-GB" } as const;

describe("a range", () => {
  it.each([
    ["2027-03-03", "2027-04-01", "3 Mar – 1 Apr", "3 March to 1 April 2027"],
    ["2027-12-20", "2028-01-18", "20 Dec 2027 – 18 Jan 2028", "20 December 2027 to 18 January 2028"],
    ["2028-03-03", "2028-04-01", "3 Mar – 1 Apr 2028", "3 March to 1 April 2028"],
  ])("from %s to %s", (from, to, short, full) => {
    expect(rangeText({ from, to }, context)).toBe(short);
    expect(fullRangeText({ from, to }, context)).toBe(full);
  });

  it("of one day has its date only once", () => {
    expect(fullRangeText({ from: "2099-12-31", to: "2099-12-31" }, context)).toBe("31 December 2099");
  });
});

describe("the heading of a day", () => {
  it.each([
    ["2027-03-03", 1, "Yesterday · Wed 3 Mar", "Yesterday, Wednesday 3 March 2027, 1 task"],
    ["2027-03-04", 3, "Today · Thu 4 Mar", "Today, Thursday 4 March 2027, 3 tasks"],
    ["2027-03-05", 2, "Tomorrow · Fri 5 Mar", "Tomorrow, Friday 5 March 2027, 2 tasks"],
    ["2027-03-06", 2, "Sat 6 Mar", "Saturday 6 March 2027, 2 tasks"],
    ["2028-03-06", 2, "Mon 6 Mar 2028", "Monday 6 March 2028, 2 tasks"],
  ])("%s", (day, count, text, spoken) => {
    // Some versions of the language data have a comma after the weekday.
    const plain = ({ text, spoken }: { text: string; spoken: string }) => ({
      text: text.replace(/^((?:\w+ · )?\w+), /, "$1 "),
      spoken: spoken.replace(/(day), (\d)/, "$1 $2"),
    });
    expect(plain(dayHeading(day, count, context))).toEqual({ text, spoken });
  });
});

/** Some versions of the language data have a comma after the weekday. */
const plain = (text: string) => text.replaceAll(/(day|\b\w{3}), (\d)/g, "$1 $2");

describe("the title of a view", () => {
  const titleOf = (view: CalendarViewName, day: string, to = day) => {
    const { text, short, spoken } = rangeTitle(view, day, { from: day, to }, context);
    return [text, short, spoken].map(plain);
  };

  it("names the days, the month or the day", () => {
    expect(titleOf("agenda", "2027-03-03", "2027-04-01")).toEqual(["3 Mar – 1 Apr", "3 Mar – 1 Apr", "3 March to 1 April 2027"]);
    expect(titleOf("month", "2027-03-31")).toEqual(["March 2027", "March 2027", "March 2027"]);
    expect(titleOf("day", "2027-03-03")).toEqual(["Wednesday 3 Mar 2027", "Wed 3 Mar 2027", "Wednesday 3 March 2027"]);
  });

  it.each(["week", "three-days", "timeline"] as const)("%s: names both ends, with what they share once", (view) => {
    expect(titleOf(view, "2027-03-01", "2027-03-07")).toEqual(["1 – 7 Mar 2027", "1 – 7 Mar 2027", "1 March to 7 March 2027"]);
    expect(titleOf(view, "2027-03-29", "2027-04-04")[0]).toBe("29 Mar – 4 Apr 2027");
    expect(titleOf(view, "2026-12-28", "2027-01-03")).toEqual([
      "28 Dec 2026 – 3 Jan 2027",
      "28 Dec 2026 – 3 Jan 2027",
      "28 December 2026 to 3 January 2027",
    ]);
  });

  it("is announced, with the view if that changed", () => {
    const title = rangeTitle("month", "2027-03-31", { from: "2027-03-01", to: "2027-04-04" }, context);
    expect(announcement("month", title, false)).toBe("March 2027.");
    expect(announcement("month", title, true)).toBe("Month view, March 2027.");
    expect(announcement("week", title, true)).toBe("Week view, March 2027.");
    expect(announcement("three-days", title, true)).toBe("Three days view, March 2027.");
  });
});

it("says nothing about the number of tasks before it is known", () => {
  expect(plain(dayHeading("2027-03-06", null, context).spoken)).toBe("Saturday 6 March 2027");
});

it("names the month only where the next one begins", () => {
  expect(dayNumber("2027-04-01", true, context)).toBe("1 Apr");
  expect(dayNumber("2027-04-02", true, context)).toBe("2");
  expect(dayNumber("2027-04-01", false, context)).toBe("1");
});

it("says the days of a bar, with the year once if it is the same", () => {
  const says = (from: string, to: string) => plain(barDates({ from, to }, context));
  expect(says("2027-03-02", "2027-03-02")).toBe("Tuesday 2 March 2027");
  expect(says("2027-03-04", "2027-03-06")).toBe("from Thursday 4 March to Saturday 6 March 2027");
  expect(says("2026-12-31", "2027-01-02")).toBe("from Thursday 31 December 2026 to Saturday 2 January 2027");
});

it("counts tasks in words", () => {
  expect([0, 1, 2].map(taskCount)).toEqual(["no tasks", "1 task", "2 tasks"]);
});

it("tells the two hours apart that happen twice", () => {
  const texts = hoursOf("2027-10-31", BUDAPEST).hours.map((hour) => hourText(hour, context));
  expect(texts.slice(1, 5)).toEqual(["01:00", "02:00 GMT+2", "02:00 GMT+1", "03:00"]);
});

it("says that a task is overdue on its day", () => {
  const late = row("a", { dueAt: at("2027-03-04 09:00"), timeZone: BUDAPEST });
  expect(taskOnDay(late, "2027-03-04", "Work", context)).toEqual({
    time: "Overdue · 09:00",
    isLate: true,
    description: "Overdue, 09:00, List: Work",
  });
  expect(taskOnDay({ ...late, completedAt: context.now }, "2027-03-04", "Work", context)).toEqual({
    time: "09:00",
    isLate: false,
    description: "09:00, Completed, List: Work",
  });
});

describe("where a dragged task would be", () => {
  const none = { dueDate: null, dueAt: null, startDate: null, startAt: null, timeZone: null };
  const timed = (startAt: Date | null, dueAt: Date) => ({ ...none, startAt, dueAt, timeZone: BUDAPEST });
  it.each([
    [{ ...none, dueDate: "2027-03-05" }, "Fri 5 Mar"],
    [{ ...none, startDate: "2027-03-05", dueDate: "2027-03-05" }, "Fri 5 Mar"],
    [{ ...none, startDate: "2027-03-05", dueDate: "2027-03-07" }, "Fri 5 Mar – Sun 7 Mar"],
    [timed(null, at("2027-03-05 14:15")), "Fri 5 Mar, 14:15"],
    [timed(at("2027-03-05 14:15"), at("2027-03-05 15:15")), "Fri 5 Mar, 14:15–15:15"],
    [timed(at("2027-03-05 22:00"), at("2027-03-06 02:00")), "Fri 5 Mar, 22:00 – Sat 6 Mar, 02:00"],
  ])("says it in short: %#", (dates, text) => {
    // Some versions of the language data have a comma after the weekday.
    expect(placeText(dates, context).replace(/([a-z]{3}), (?=\d+ )/gi, "$1 ")).toBe(text);
  });
});

describe("the time of a task on a day", () => {
  const timed = (due: string, start?: string) =>
    row("a", { dueAt: at(due), startAt: start ? at(start) : null, timeZone: BUDAPEST });
  const textOn = (task: ReturnType<typeof row>, day: string) => timeOnDay(task, day, context).text;

  it("is “All day”, with the number of the day for more than one", () => {
    expect(timeOnDay(row("a", { dueDate: "2027-03-05" }), "2027-03-05", context)).toEqual({
      text: "All day",
      spoken: "All day",
    });
    expect(textOn(row("a", { startDate: "2027-03-05", dueDate: "2027-03-05" }), "2027-03-05")).toBe("All day");
    const trip = row("a", { startDate: "2027-03-27", dueDate: "2027-03-29" });
    expect(["2027-03-27", "2027-03-28", "2027-03-29"].map((day) => textOn(trip, day))).toEqual([
      "All day · Day 1 of 3",
      "All day · Day 2 of 3",
      "All day · Day 3 of 3",
    ]);
  });

  it("is when it is due, or from its start to then", () => {
    expect(textOn(timed("2027-03-05 17:00"), "2027-03-05")).toBe("17:00");
    expect(textOn(timed("2027-03-05 17:00", "2027-03-05 17:00"), "2027-03-05")).toBe("17:00");
    expect(timeOnDay(timed("2027-03-05 15:00", "2027-03-05 14:00"), "2027-03-05", context)).toEqual({
      text: "14:00–15:00",
      spoken: "14:00 to 15:00",
    });
  });

  it("goes until midnight on the same day", () => {
    expect(textOn(timed("2027-03-06 00:00", "2027-03-05 22:00"), "2027-03-05")).toBe("22:00–00:00");
    expect(textOn(timed("2027-03-07 00:00", "2027-03-05 22:00"), "2027-03-06")).toBe("→ 00:00");
  });

  it("says on each day of a longer task where it goes on", () => {
    const night = timed("2027-03-07 10:00", "2027-03-05 22:00");
    const spoken = (day: string) => timeOnDay(night, day, context).spoken.replaceAll(/(Fri|Sun), /g, "$1 ");
    expect(["2027-03-05", "2027-03-06", "2027-03-07"].map((day) => textOn(night, day))).toEqual([
      "22:00 →",
      "All day · continues",
      "→ 10:00",
    ]);
    expect(spoken("2027-03-05")).toBe("22:00, continues to Sun 7 Mar, 10:00");
    expect(spoken("2027-03-06")).toBe("Continues from Fri 5 Mar, 22:00 to Sun 7 Mar, 10:00");
    expect(spoken("2027-03-07")).toBe("Ends at 10:00, started Fri 5 Mar, 22:00");
  });
});

it("says to which day a bar goes on, if the time does not say it already", () => {
  const trip = row("a", { startDate: "2027-03-04", dueDate: "2027-03-06" });
  expect(continuesText(trip, "2027-03-04", context)?.replace(",", "")).toBe("Continues to Saturday 6 March");
  expect(continuesText(trip, "2027-03-06", context)).toBeNull();
  expect(continuesText(row("a", { dueDate: "2027-03-04" }), "2027-03-04", context)).toBeNull();
  const night = row("a", { startAt: at("2027-03-04 22:00"), dueAt: at("2027-03-07 10:00"), timeZone: BUDAPEST });
  expect(continuesText(night, "2027-03-05", context)).toBeNull();
});

it("describes a task with its list, and what else there is to say", () => {
  expect(describeTask("17:00", row("a"), "Work")).toBe("17:00, List: Work");
  expect(describeTask("All day", row("a", { completedAt: context.now, priority: 3 }), "Work")).toBe(
    "All day, Completed, List: Work, Priority: High",
  );
  expect(describeTask("All day", row("a"), undefined)).toBe("All day");
  const repeating = row("a", { dueDate: "2027-03-04", occurrenceDate: "2027-03-04", priority: 1 });
  expect(describeTask("All day", repeating, "Work")).toBe("All day, Repeating, List: Work, Priority: Low");
  expect(describeTask("All day", { ...repeating, completedAt: context.now }, undefined)).toBe("All day, Completed, Priority: Low");
});
