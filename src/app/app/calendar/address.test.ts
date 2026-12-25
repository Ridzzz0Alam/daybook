import { describe, expect, it } from "vitest";
import { moreDays, periodFrom, periodOf, readAddress, stepFrom } from "./address";

const read = (query: string) => readAddress(new URLSearchParams(query));

describe("the address", () => {
  it("has the view and the date, or the agenda from today", () => {
    expect(read("")).toEqual({ view: "agenda", date: null, wrong: [] });
    expect(read("view=agenda&date=2027-03-05&task=a")).toEqual({ view: "agenda", date: "2027-03-05", wrong: [] });
    expect(read("view=month")).toEqual({ view: "month", date: null, wrong: [] });
    expect(read("view=day&date=2027-03-05")).toEqual({ view: "day", date: "2027-03-05", wrong: [] });
    expect(read("view=week")).toEqual({ view: "week", date: null, wrong: [] });
    expect(read("view=three-days&date=2027-03-05")).toEqual({ view: "three-days", date: "2027-03-05", wrong: [] });
  });

  it.each(["2027-02-30", "2100-01-01", "1969-12-31", "tomorrow", "2027-3-5", ""])("does not take the date %j", (date) => {
    expect(read(`view=month&date=${date}`)).toEqual({ view: "month", date: null, wrong: ["date"] });
  });

  it.each(["year", "three days", "Agenda", ""])("does not take the view %j, which is not there", (view) => {
    expect(read(`view=${view}&date=2027-03-05`)).toEqual({ view: "agenda", date: "2027-03-05", wrong: ["view"] });
  });
});

describe("the period of the agenda", () => {
  it("is 30 days from its first one, and ends with 2099", () => {
    expect(periodFrom("2027-03-03", 30)).toEqual({ from: "2027-03-03", to: "2027-04-01" });
    expect(periodFrom("2099-12-20", 30)).toEqual({ from: "2099-12-20", to: "2099-12-31" });
  });

  it("goes back and on by 30 days, but not out of the years that a task can have", () => {
    expect(stepFrom("agenda", "2027-03-03", -1)).toBe("2027-02-01");
    expect(stepFrom("agenda", "2027-03-03", 1)).toBe("2027-04-02");
    expect(stepFrom("agenda", "1970-01-31", -1)).toBe("1970-01-01");
    expect(stepFrom("agenda", "1970-01-30", -1)).toBeNull();
    expect(stepFrom("agenda", "2099-12-01", 1)).toBe("2099-12-31");
    expect(stepFrom("agenda", "2099-12-02", 1)).toBeNull();
  });

  it("grows by 30 days, up to 366 and to the end of 2099", () => {
    expect(moreDays("2027-03-03", 30)).toBe(60);
    expect(moreDays("2027-03-03", 360)).toBe(366);
    expect(moreDays("2027-03-03", 366)).toBeNull();
    expect(moreDays("2099-12-02", 30)).toBeNull();
    expect(moreDays("2099-12-01", 30)).toBe(60);
  });
});

describe("a month", () => {
  const month = (day: string, weekStart: 0 | 1 | 6) => periodOf("month", day, { days: 30, weekStart });

  it("has whole weeks, from the week start in the settings", () => {
    expect(month("2027-03-17", 1)).toEqual({ from: "2027-03-01", to: "2027-04-04" });
    expect(month("2027-03-17", 0)).toEqual({ from: "2027-02-28", to: "2027-04-03" });
    expect(month("2027-03-17", 6)).toEqual({ from: "2027-02-27", to: "2027-04-02" });
    expect(month("2027-05-31", 1)).toEqual({ from: "2027-04-26", to: "2027-06-06" });
  });

  it("does not ask for days that no task can have", () => {
    expect(month("1970-01-15", 1)).toEqual({ from: "1970-01-01", to: "1970-02-01" });
    expect(month("2099-12-15", 1)).toEqual({ from: "2099-11-30", to: "2099-12-31" });
  });

  it("goes to the same day of the month beside it, or the last one", () => {
    expect(stepFrom("month", "2027-03-31", -1)).toBe("2027-02-28");
    expect(stepFrom("month", "2027-03-31", 1)).toBe("2027-04-30");
    expect(stepFrom("month", "1970-01-31", -1)).toBeNull();
    expect(stepFrom("month", "2099-12-01", 1)).toBeNull();
  });
});

describe("a week", () => {
  const week = (day: string, weekStart: 0 | 1 | 6) => periodOf("week", day, { days: 30, weekStart });

  it("has seven days, from the week start in the settings", () => {
    expect(week("2027-03-04", 1)).toEqual({ from: "2027-03-01", to: "2027-03-07" });
    expect(week("2027-03-07", 1)).toEqual({ from: "2027-03-01", to: "2027-03-07" });
    expect(week("2027-03-07", 0)).toEqual({ from: "2027-03-07", to: "2027-03-13" });
    expect(week("2027-03-04", 6)).toEqual({ from: "2027-02-27", to: "2027-03-05" });
  });

  it("does not ask for days that no task can have", () => {
    expect(week("1970-01-02", 1)).toEqual({ from: "1970-01-01", to: "1970-01-04" });
    expect(week("2099-12-30", 1)).toEqual({ from: "2099-12-28", to: "2099-12-31" });
  });

  it("goes to the same weekday of the week beside it", () => {
    expect(stepFrom("week", "2027-03-04", -1)).toBe("2027-02-25");
    expect(stepFrom("week", "2027-03-28", 1)).toBe("2027-04-04");
    expect(stepFrom("week", "1970-01-07", -1)).toBeNull();
    expect(stepFrom("week", "2099-12-25", 1)).toBeNull();
  });
});

describe("three days", () => {
  const threeDays = (day: string) => periodOf("three-days", day, { days: 30, weekStart: 1 });

  it("begin with the date, whatever the weekday", () => {
    expect(threeDays("2027-03-04")).toEqual({ from: "2027-03-04", to: "2027-03-06" });
    expect(threeDays("2027-12-31")).toEqual({ from: "2027-12-31", to: "2028-01-02" });
    expect(threeDays("2099-12-30")).toEqual({ from: "2099-12-30", to: "2099-12-31" });
  });

  it("go back and on by three", () => {
    expect(stepFrom("three-days", "2027-03-01", -1)).toBe("2027-02-26");
    expect(stepFrom("three-days", "2027-03-04", 1)).toBe("2027-03-07");
    expect(stepFrom("three-days", "1970-01-03", -1)).toBeNull();
    expect(stepFrom("three-days", "2099-12-29", 1)).toBeNull();
  });
});

describe("the timeline", () => {
  const timeline = (day: string, weekStart: 0 | 1 | 6 = 1) => periodOf("timeline", day, { days: 30, weekStart });

  it("has four weeks, from the start of the week", () => {
    expect(read("view=timeline")).toEqual({ view: "timeline", date: null, wrong: [] });
    expect(timeline("2027-03-04")).toEqual({ from: "2027-03-01", to: "2027-03-28" });
    expect(timeline("2027-03-07", 0)).toEqual({ from: "2027-03-07", to: "2027-04-03" });
    expect(timeline("1970-01-02")).toEqual({ from: "1970-01-01", to: "1970-01-25" });
    expect(timeline("2099-12-20")).toEqual({ from: "2099-12-14", to: "2099-12-31" });
  });

  it("goes back and on by as many", () => {
    expect(stepFrom("timeline", "2027-03-04", -1)).toBe("2027-02-04");
    expect(stepFrom("timeline", "2027-03-04", 1)).toBe("2027-04-01");
    expect(stepFrom("timeline", "2099-12-04", 1)).toBeNull();
  });
});

it("a day goes on by one", () => {
  expect(periodOf("day", "2027-03-04", { days: 30, weekStart: 1 })).toEqual({ from: "2027-03-04", to: "2027-03-04" });
  expect(stepFrom("day", "2027-03-01", -1)).toBe("2027-02-28");
  expect(stepFrom("day", "2027-12-31", 1)).toBe("2028-01-01");
  expect(stepFrom("day", "1970-01-01", -1)).toBeNull();
  expect(stepFrom("day", "2099-12-31", 1)).toBeNull();
});
