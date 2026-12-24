import { describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates/zoned";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import { type DateContext, dueText, formatDate, plainDueText, preferredLocale, startText, weekdayText } from "./date-text";

const BUDAPEST = "Europe/Budapest";
const at = (text: string, timeZone = BUDAPEST) => {
  const [date = "", time = ""] = text.split(" ");
  return localToInstant({ date, time }, timeZone).instant;
};
const context = (now: Date, extra: Partial<DateContext> = {}): DateContext => ({
  now,
  timeZone: BUDAPEST,
  weekStart: 1,
  locale: "en-GB",
  ...extra,
});
const noon = context(at("2027-03-04 12:00"));
const allDay = (dueDate: string, completedAt: Date | null = null) => ({ ...NO_DATES, dueDate, completedAt });
const timed = (dueAt: Date, completedAt: Date | null = null) => ({ ...NO_DATES, dueAt, timeZone: BUDAPEST, completedAt });

describe("the due date", () => {
  it("is nothing without one", () => {
    expect(dueText({ ...NO_DATES, completedAt: null }, noon)).toBeNull();
  });

  it.each([
    ["2027-03-04", "Today", "today"],
    ["2027-03-05", "Tomorrow", "plain"],
    ["2027-03-06", "6 Mar", "plain"],
    ["2027-12-31", "31 Dec", "plain"],
    ["2028-03-05", "5 Mar 2028", "plain"],
    ["2027-03-03", "Overdue · Yesterday", "overdue"],
    ["2027-03-02", "Overdue · 2 Mar", "overdue"],
    ["2026-12-31", "Overdue · 31 Dec 2026", "overdue"],
  ])("all-day on %s is “%s”", (date, text, look) => {
    expect(dueText(allDay(date), noon)).toEqual({ text, look });
  });

  it.each([
    ["2027-03-04 17:00", "Today, 17:00", "today"],
    ["2027-03-04 12:01", "Today, 12:01", "today"],
    ["2027-03-04 12:00", "Overdue · Today, 12:00", "overdue"],
    ["2027-03-04 09:00", "Overdue · Today, 09:00", "overdue"],
    ["2027-03-05 09:30", "Tomorrow, 09:30", "plain"],
    ["2027-03-03 23:59", "Overdue · Yesterday, 23:59", "overdue"],
    ["2027-03-08 14:00", "8 Mar, 14:00", "plain"],
    ["2028-03-05 14:00", "5 Mar 2028, 14:00", "plain"],
  ])("timed at %s is “%s”", (due, text, look) => {
    expect(dueText(timed(at(due)), noon)).toEqual({ text, look });
  });

  it("is never overdue on a completed task", () => {
    expect(dueText(allDay("2027-03-03", noon.now), noon)).toEqual({ text: "Yesterday", look: "plain" });
    expect(dueText(timed(at("2027-03-04 09:00"), noon.now), noon)).toEqual({ text: "Today, 09:00", look: "plain" });
  });

  it("changes at midnight in the user's zone", () => {
    const before = context(new Date("2027-03-04T22:59:59Z"));
    const after = context(new Date("2027-03-04T23:00:00Z"));
    expect(dueText(allDay("2027-03-04"), before)?.text).toBe("Today");
    expect(dueText(allDay("2027-03-04"), after)?.text).toBe("Overdue · Yesterday");
    expect(dueText(allDay("2027-03-05"), before)?.text).toBe("Tomorrow");
    expect(dueText(allDay("2027-03-05"), after)?.text).toBe("Today");
  });

  it("moves with the zone when it has a time, and stays the same day when it has none", () => {
    const newYork = context(noon.now, { timeZone: "America/New_York" });
    const auckland = context(noon.now, { timeZone: "Pacific/Auckland" });
    const due = at("2027-03-05 17:00");
    expect(dueText(timed(due), noon)?.text).toBe("Tomorrow, 17:00");
    expect(dueText(timed(due), newYork)?.text).toBe("Tomorrow, 11:00");
    // It is 5 March there already, and the task is due on the 6th.
    expect(dueText(timed(due), auckland)?.text).toBe("Tomorrow, 05:00");
    expect(dueText(allDay("2027-03-05"), auckland)?.text).toBe("Today");
    for (const zone of [newYork, auckland]) expect(dueText(allDay("2027-03-09"), zone)?.text).toBe("9 Mar");
  });

  it("is in the way of the browser's language", () => {
    const american = context(noon.now, { locale: "en-US" });
    expect(dueText(timed(at("2028-03-05 17:00")), american)?.text).toMatch(/^Mar 5, 2028, 5:00\sPM$/);
  });
});

it("says the start without “Overdue”", () => {
  expect(startText({ ...NO_DATES, dueDate: "2027-03-05", startDate: "2027-03-01" }, noon)).toBe("1 Mar");
  expect(startText({ ...timed(at("2027-03-05 17:00")), startAt: at("2027-03-03 09:00") }, noon)).toBe("Yesterday, 09:00");
  expect(startText(allDay("2027-03-05"), noon)).toBeNull();
});

it("formats a calendar date as that date", () => {
  expect(formatDate("2027-03-05", "en-GB", { dateStyle: "long" })).toBe("5 March 2027");
});

it.each([
  ["en-US,en;q=0.9,hu;q=0.8", "en-US"],
  ["hu", "hu"],
  ["de;q=0.7", "de"],
  ["*", "en-GB"],
  ["not a language!", "en-GB"],
  ["", "en-GB"],
  [null, "en-GB"],
])("takes the language of %j", (header, locale) => {
  expect(preferredLocale(header)).toBe(locale);
});

it("says when something is due also when that has passed", () => {
  expect(plainDueText(allDay("2027-03-03"), noon)).toBe("Yesterday");
  expect(plainDueText(timed(at("2027-03-04 09:00")), noon)).toBe("Today, 09:00");
  expect(plainDueText(NO_DATES, noon)).toBeNull();
});

describe("a date with its weekday", () => {
  // Versions of the language data differ in the comma after the weekday.
  it.each([
    ["2027-03-04", /^Thu,? 4 Mar$/, /^Thu,? 4 March 2027$/],
    ["2028-02-29", /^Tue,? 29 Feb 2028$/, /^Tue,? 29 February 2028$/],
  ])("on %s", (date, short, full) => {
    expect(weekdayText({ ...NO_DATES, dueDate: date }, noon)).toMatch(short);
    expect(weekdayText({ ...NO_DATES, dueDate: date }, noon, true)).toMatch(full);
  });

  it("has the day and the time in the user's zone", () => {
    const dates = { ...NO_DATES, dueAt: at("2027-03-05 00:30"), timeZone: BUDAPEST };
    expect(weekdayText(dates, noon)).toMatch(/^Fri,? 5 Mar, 00:30$/);
    expect(weekdayText(dates, { ...noon, timeZone: "America/New_York" })).toMatch(/^Thu,? 4 Mar, 18:30$/);
  });

  it("is empty without a date", () => {
    expect(weekdayText(NO_DATES, noon)).toBe("");
  });
});
