import { describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates/zoned";
import { row } from "../tasks/test-tasks";
import { dayHeading, describeTask, fullRangeText, rangeText, timeOnDay } from "./calendar-text";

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

it("describes a task with its list, and what else there is to say", () => {
  expect(describeTask("17:00", row("a"), "Work")).toBe("17:00, List: Work");
  expect(describeTask("All day", row("a", { completedAt: context.now, priority: 3 }), "Work")).toBe(
    "All day, Completed, List: Work, Priority: High",
  );
  expect(describeTask("All day", row("a"), undefined)).toBe("All day");
});
