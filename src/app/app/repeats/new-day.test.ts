import { describe, expect, it } from "vitest";
import { parseRule, writeRule } from "@/modules/recurrence/domain/rule-text";
import { newRepeat, startOfRepeat } from "@/modules/tasks/domain/repeats";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import { fitsRule, isLastOne, ruleOnNewDay, toggleDay } from "./new-day";

const ZONE = "Europe/Budapest";
const on = (dueDate: string) => ({ ...NO_DATES, dueDate });

/** What a task that is due on `date` has once it repeats by `text`. */
function repeating(text: string, date: string) {
  const parsed = parseRule(text);
  const start = parsed.ok && startOfRepeat(parsed.rule, on(date));
  if (!parsed.ok || !start) throw new Error(`Not a rule from ${date} on: ${text}`);
  return newRepeat(parsed.rule, start);
}
const occurrence = (originalDate: string) => ({ originalDate, dates: on(originalDate) });

describe("a repeating task on a new day", () => {
  it.each([
    ["one weekday", "FREQ=WEEKLY;BYDAY=TH", "2027-03-04", "2027-03-05", "FREQ=WEEKLY;BYDAY=FR"],
    ["the weekday of the first date", "FREQ=WEEKLY", "2027-03-04", "2027-03-05", "FREQ=WEEKLY;BYDAY=FR"],
    ["one of several weekdays", "FREQ=WEEKLY;BYDAY=MO,TH", "2027-03-04", "2027-03-05", "FREQ=WEEKLY;BYDAY=MO,FR"],
    ["every second week", "FREQ=WEEKLY;INTERVAL=2;BYDAY=TH", "2027-03-04", "2027-03-06", "FREQ=WEEKLY;INTERVAL=2;BYDAY=SA"],
    ["a day of the month", "FREQ=MONTHLY;BYMONTHDAY=4", "2027-03-04", "2027-03-05", "FREQ=MONTHLY;BYMONTHDAY=5"],
    ["the last day of the month", "FREQ=MONTHLY;BYMONTHDAY=-1", "2027-03-31", "2027-03-30", "FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1"],
    ["the first Thursday", "FREQ=MONTHLY;BYDAY=1TH", "2027-03-04", "2027-03-05", "FREQ=MONTHLY;BYDAY=1FR"],
    ["a day of the year", "FREQ=YEARLY", "2027-03-04", "2027-04-01", "FREQ=YEARLY"],
    ["a fifth weekday", "FREQ=MONTHLY;BYDAY=1TH", "2027-03-04", "2027-03-31", "FREQ=MONTHLY;BYDAY=-1WE"],
  ])("changes %s", (_name, rule, from, to, expected) => {
    const stored = repeating(rule, from);
    expect(fitsRule(stored, occurrence(from), on(to), ZONE)).toBe(false);

    const next = ruleOnNewDay(stored, occurrence(from), on(to), ZONE);
    // The same rule in the one spelling.
    const parsed = parseRule(expected);
    expect(writeRule(next)).toBe(parsed.ok && writeRule(parsed.rule));
    expect(startOfRepeat(next, on(to))?.startsOn).toBe(to);
  });

  it.each([
    ["every day", "FREQ=DAILY", "2027-03-04", "2027-03-06"],
    ["another weekday that it has", "FREQ=WEEKLY;BYDAY=MO,TH", "2027-03-04", "2027-03-08"],
    ["the same weekday", "FREQ=WEEKLY;BYDAY=TH", "2027-03-04", "2027-03-11"],
    ["the same day of another year", "FREQ=YEARLY", "2027-03-04", "2028-03-04"],
  ])("keeps the rule for %s", (_name, rule, from, to) => {
    expect(fitsRule(repeating(rule, from), occurrence(from), on(to), ZONE)).toBe(true);
  });

  it("keeps the times that are left", () => {
    const stored = repeating("FREQ=WEEKLY;BYDAY=TH;COUNT=5", "2027-03-04");
    const next = ruleOnNewDay(stored, occurrence("2027-03-18"), on("2027-03-19"), ZONE);
    expect(next.end).toEqual({ kind: "count", count: 3 });
  });

  it("lets the user choose the other weekdays, but not release the new one", () => {
    const stored = repeating("FREQ=WEEKLY;BYDAY=MO,TH", "2027-03-04");
    const rule = ruleOnNewDay(stored, occurrence("2027-03-04"), on("2027-03-05"), ZONE);
    expect(toggleDay(rule, "FR", "FR")).toBe(rule);
    expect(toggleDay(rule, "MO", "FR")).toMatchObject({ weekdays: ["FR"] });
    expect(toggleDay(rule, "TU", "FR")).toMatchObject({ weekdays: ["MO", "TU", "FR"] });
  });

  it("knows the last one", () => {
    const stored = repeating("FREQ=WEEKLY;BYDAY=TH;COUNT=2", "2027-03-04");
    expect(isLastOne(stored, occurrence("2027-03-04"), ZONE)).toBe(false);
    expect(isLastOne(stored, occurrence("2027-03-11"), ZONE)).toBe(true);
  });
});
