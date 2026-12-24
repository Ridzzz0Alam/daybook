import { describe, expect, it } from "vitest";
import { moreDays, periodFrom, readAddress, stepPeriod } from "./address";

const read = (query: string) => readAddress(new URLSearchParams(query));

describe("the address", () => {
  it("has the date, or none for today", () => {
    expect(read("")).toEqual({ date: null, wrong: [] });
    expect(read("view=agenda&date=2027-03-05&task=a")).toEqual({ date: "2027-03-05", wrong: [] });
  });

  it.each(["2027-02-30", "2100-01-01", "1969-12-31", "tomorrow", "2027-3-5", ""])("does not take the date %j", (date) => {
    expect(read(`date=${date}`)).toEqual({ date: null, wrong: ["date"] });
  });

  it.each(["month", "timeline", "Agenda", ""])("does not take the view %j, which is not there", (view) => {
    expect(read(`view=${view}&date=2027-03-05`)).toEqual({ date: "2027-03-05", wrong: ["view"] });
  });
});

describe("the period", () => {
  it("is 30 days from its first one, and ends with 2099", () => {
    expect(periodFrom("2027-03-03", 30)).toEqual({ from: "2027-03-03", to: "2027-04-01" });
    expect(periodFrom("2099-12-20", 30)).toEqual({ from: "2099-12-20", to: "2099-12-31" });
  });

  it("goes back and on by 30 days, but not out of the years that a task can have", () => {
    expect(stepPeriod("2027-03-03", -1)).toBe("2027-02-01");
    expect(stepPeriod("2027-03-03", 1)).toBe("2027-04-02");
    expect(stepPeriod("1970-01-31", -1)).toBe("1970-01-01");
    expect(stepPeriod("1970-01-30", -1)).toBeNull();
    expect(stepPeriod("2099-12-01", 1)).toBe("2099-12-31");
    expect(stepPeriod("2099-12-02", 1)).toBeNull();
  });

  it("grows by 30 days, up to 366 and to the end of 2099", () => {
    expect(moreDays("2027-03-03", 30)).toBe(60);
    expect(moreDays("2027-03-03", 360)).toBe(366);
    expect(moreDays("2027-03-03", 366)).toBeNull();
    expect(moreDays("2099-12-02", 30)).toBeNull();
    expect(moreDays("2099-12-01", 30)).toBe(60);
  });
});
