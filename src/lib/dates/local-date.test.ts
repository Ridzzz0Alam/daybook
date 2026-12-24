import { expect, it } from "vitest";
import { describeInMachineZones } from "@/test/machine-zones";
import { addDays, addMonths, daysBetween, isValidDate, startOfWeek } from "./local-date";

describeInMachineZones("local dates", () => {
  it.each(["1970-01-01", "2027-03-05", "2028-02-29", "2099-12-31"])("accepts %s", (value) => {
    expect(isValidDate(value)).toBe(true);
  });

  it.each([
    "2027-02-30",
    "2027-02-29",
    "2027-04-31",
    "2027-13-01",
    "2027-00-10",
    "1969-12-31",
    "2100-01-01",
    "2027-3-5",
    "20270305",
    "2027-03-05T00:00",
    " 2027-03-05",
    "2027-03-05\n",
    "",
  ])("refuses %j", (value) => {
    expect(isValidDate(value)).toBe(false);
  });

  it.each([
    ["2027-03-28", 1, "2027-03-29"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2027-01-01", -1, "2026-12-31"],
    ["2099-12-31", 1, "2100-01-01"],
  ])("%s and %i days is %s", (date, days, expected) => {
    expect(addDays(date, days)).toBe(expected);
  });

  it.each([
    ["2027-01-31", 1, "2027-02-28"],
    ["2028-01-31", 1, "2028-02-29"],
    ["2027-03-31", -1, "2027-02-28"],
    ["2028-02-29", 12, "2029-02-28"],
    ["2027-12-05", 1, "2028-01-05"],
  ])("%s and %i months is %s", (date, months, expected) => {
    expect(addMonths(date, months)).toBe(expected);
  });

  it("counts days in both directions", () => {
    expect(daysBetween("2027-01-01", "2028-01-01")).toBe(365);
    expect(daysBetween("2027-03-28", "2027-03-28")).toBe(0);
    expect(daysBetween("2027-03-29", "2027-03-27")).toBe(-2);
  });

  // 3 March 2027 is a Wednesday, 6 March a Saturday, 7 March a Sunday, 8 March a Monday.
  it.each([
    ["2027-03-03", 1, "2027-03-01"],
    ["2027-03-03", 0, "2027-02-28"],
    ["2027-03-03", 6, "2027-02-27"],
    ["2027-03-06", 6, "2027-03-06"],
    ["2027-03-07", 0, "2027-03-07"],
    ["2027-03-07", 1, "2027-03-01"],
    ["2027-03-08", 1, "2027-03-08"],
  ] as const)("the week of %s with week start %i begins on %s", (date, weekStart, expected) => {
    expect(startOfWeek(date, weekStart)).toBe(expected);
  });
});
