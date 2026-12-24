import { describe, expect, it } from "vitest";
import { dayForKey, fullWeeksOf, hasMonthBeside, stepMonths, weeksOf } from "./month";

const numbers = (weeks: (string | null)[][]) =>
  weeks.map((week) => week.map((day) => (day ? String(Number(day.slice(8))) : ".")).join(" "));

describe("the weeks of a month", () => {
  it("start on the day in the settings", () => {
    expect(numbers(weeksOf("2027-03-17", 1))).toEqual([
      "1 2 3 4 5 6 7",
      "8 9 10 11 12 13 14",
      "15 16 17 18 19 20 21",
      "22 23 24 25 26 27 28",
      "29 30 31 . . . .",
    ]);
    expect(numbers(weeksOf("2027-03-17", 0))[0]).toBe(". 1 2 3 4 5 6");
    expect(numbers(weeksOf("2027-03-17", 6))[0]).toBe(". . 1 2 3 4 5");
  });

  it("can be four or six", () => {
    expect(weeksOf("2027-02-01", 1)).toHaveLength(4);
    expect(weeksOf("2027-05-01", 1)).toHaveLength(6);
  });

  it("are there for the first and the last month", () => {
    expect(weeksOf("1970-01-01", 1).flat().filter(Boolean)).toHaveLength(31);
    expect(weeksOf("2099-12-31", 1).flat().filter(Boolean)).toHaveLength(31);
  });
});

describe("the full weeks of a month", () => {
  it("have the days of the months beside it", () => {
    const weeks = fullWeeksOf("2027-03-17", 0);
    expect(weeks).toHaveLength(5);
    expect(weeks[0]?.[0]).toBe("2027-02-28");
    expect(weeks[4]?.[6]).toBe("2027-04-03");
  });

  it("have no days that a task cannot have", () => {
    expect(fullWeeksOf("1970-01-01", 1)[0]).toEqual([null, null, null, "1970-01-01", "1970-01-02", "1970-01-03", "1970-01-04"]);
    expect(fullWeeksOf("2099-12-31", 1).at(-1)).toEqual(["2099-12-28", "2099-12-29", "2099-12-30", "2099-12-31", null, null, null]);
  });
});

describe("keys in the grid", () => {
  it.each([
    ["ArrowLeft", "2027-03-01", "2027-02-28"],
    ["ArrowRight", "2027-03-31", "2027-04-01"],
    ["ArrowUp", "2027-03-05", "2027-02-26"],
    ["ArrowDown", "2027-03-05", "2027-03-12"],
    ["Home", "2027-03-05", "2027-03-01"],
    ["End", "2027-03-05", "2027-03-07"],
    ["PageUp", "2027-03-31", "2027-02-28"],
    ["PageDown", "2027-03-31", "2027-04-30"],
    ["ArrowLeft", "1970-01-01", "1970-01-01"],
    ["Home", "1970-01-01", "1970-01-01"],
    ["PageUp", "1970-01-15", "1970-01-01"],
    ["ArrowDown", "2099-12-30", "2099-12-31"],
    ["PageDown", "2099-12-15", "2099-12-31"],
  ])("%s from %s goes to %s", (key, from, to) => {
    expect(dayForKey(from, { key, shiftKey: false }, 1)).toBe(to);
  });

  it("go a year with Shift, and leave out 29 February", () => {
    expect(dayForKey("2028-02-29", { key: "PageUp", shiftKey: true }, 1)).toBe("2027-02-28");
    expect(dayForKey("2028-02-29", { key: "PageDown", shiftKey: true }, 1)).toBe("2029-02-28");
  });

  it("follow the week start with Home and End", () => {
    expect(dayForKey("2027-03-05", { key: "Home", shiftKey: false }, 0)).toBe("2027-02-28");
    expect(dayForKey("2027-03-05", { key: "End", shiftKey: false }, 6)).toBe("2027-03-05");
  });

  it("leave other keys alone", () => {
    for (const key of ["Enter", " ", "Tab", "a"]) expect(dayForKey("2027-03-05", { key, shiftKey: false }, 1)).toBeUndefined();
  });
});

it("ends at January 1970 and December 2099", () => {
  expect(hasMonthBeside("1970-01-31", -1)).toBe(false);
  expect(hasMonthBeside("1970-02-01", -1)).toBe(true);
  expect(hasMonthBeside("2099-12-01", 1)).toBe(false);
  expect(stepMonths("2099-11-30", 1)).toBe("2099-12-30");
});
