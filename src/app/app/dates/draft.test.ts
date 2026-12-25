import { describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates/zoned";
import { NO_DATES, type TaskDates, wrongDateFields } from "@/modules/tasks/domain/schedule";
import {
  checkDraft,
  type DateDraft,
  draftOf,
  dueDayOf,
  isSameDates,
  phraseDates,
  pickDueDay,
  startTimeOf,
  typeDueDate,
  withoutTime,
} from "./draft";

const ZONE = "Europe/Budapest";
const at = (date: string, time: string) => localToInstant({ date, time }, ZONE).instant;
const draft = (extra: Partial<DateDraft> = {}): DateDraft => ({ dueDate: "2027-03-05", dueTime: null, start: null, ...extra });
const check = (value: DateDraft, saved: TaskDates = NO_DATES) => checkDraft(value, saved, ZONE);

const DATE_ERROR = "Enter a valid date between 1970 and 2099.";
const TIME_ERROR = "Enter a valid time as HH:MM.";
const START_ERROR = "Start must be on or before the due date.";

describe("a draft of the dates of a task", () => {
  it.each<[string, TaskDates]>([
    ["nothing", NO_DATES],
    ["a day", { ...NO_DATES, dueDate: "2027-03-05" }],
    ["days", { ...NO_DATES, dueDate: "2027-03-05", startDate: "2027-03-01" }],
    ["a time", { ...NO_DATES, dueAt: at("2027-03-05", "17:00"), timeZone: ZONE }],
    ["times", { ...NO_DATES, dueAt: at("2027-03-05", "17:00"), startAt: at("2027-03-03", "09:30"), timeZone: ZONE }],
  ])("gives back %s", (name, dates) => {
    const { dates: result } = check(draftOf(dates, ZONE), dates);
    expect(result).toEqual(name === "nothing" ? null : dates);
  });

  it("shows a timed date in the user's zone, and keeps its moment", () => {
    const dates = { ...NO_DATES, dueAt: at("2027-03-05", "17:00"), timeZone: ZONE };
    const inNewYork = draftOf(dates, "America/New_York");
    expect(inNewYork).toEqual(draft({ dueTime: "11:00" }));
    const { dates: result } = checkDraft(inNewYork, dates, "America/New_York");
    expect(result && isSameDates(result, dates)).toBe(true);
  });

  it("keeps the second of two equal times until the user types another", () => {
    // On 31 October 2027 the clocks in Budapest show 02:30 twice.
    const second = new Date("2027-10-31T01:30:00Z");
    const saved = { ...NO_DATES, dueAt: second, timeZone: ZONE };
    const opened = draftOf(saved, ZONE);
    expect(opened.dueTime).toBe("02:30");
    expect(check({ ...opened, start: { date: "2027-10-30", time: "09:00" } }, saved).dates?.dueAt).toEqual(second);
    expect(check(opened).dates?.dueAt).toEqual(new Date("2027-10-31T00:30:00Z"));
  });
});

describe("checking", () => {
  it("allows spaces around what is typed", () => {
    expect(check(draft({ dueDate: " 2027-03-05 ", dueTime: " 17:00 " })).dates?.dueAt).toEqual(at("2027-03-05", "17:00"));
  });

  it.each(["", "2027-02-30", "1969-12-31", "2100-01-01", "5 March", "2027-3-5"])("refuses the date “%s”", (dueDate) => {
    expect(check(draft({ dueDate }))).toMatchObject({ dates: null, errors: { dueDate: DATE_ERROR } });
    expect(check(draft({ start: { date: dueDate, time: null } })).errors).toEqual({ startDate: DATE_ERROR });
  });

  it.each(["", "24:00", "5pm", "9:00"])("refuses the time “%s”", (time) => {
    expect(check(draft({ dueTime: time }))).toMatchObject({ dates: null, errors: { dueTime: TIME_ERROR } });
    expect(check(draft({ dueTime: "17:00", start: { date: "2027-03-01", time } })).errors).toEqual({ startTime: TIME_ERROR });
  });

  it("names every field that is wrong", () => {
    const wrong = draft({ dueDate: "x", dueTime: "x", start: { date: "x", time: "x" } });
    expect(Object.keys(check(wrong).errors).sort()).toEqual(["dueDate", "dueTime", "startDate", "startTime"]);
  });

  it("refuses a start after the due date, and allows the same day or moment", () => {
    const start = (date: string, time: string | null = null) => ({ start: { date, time } });
    expect(check(draft(start("2027-03-06"))).errors).toEqual({ startDate: START_ERROR });
    expect(check(draft(start("2027-03-05"))).dates).toMatchObject({ startDate: "2027-03-05" });
    expect(check(draft({ dueTime: "17:00", ...start("2027-03-05", "17:01") })).errors).toEqual({ startDate: START_ERROR });
    expect(check(draft({ dueTime: "17:00", ...start("2027-03-05", "17:00") })).dates).not.toBeNull();
  });

  it("gives only dates that a task can have", () => {
    for (const dueTime of [null, "17:00"]) {
      const { dates } = check(draft({ dueTime, start: { date: "2027-03-01", time: null } }));
      expect(dates && wrongDateFields(dates)).toEqual([]);
    }
  });
});

describe("times that the clocks skip", () => {
  // On 28 March 2027 the clocks in Budapest go from 02:00 to 03:00.
  it("are named with the time that takes their place", () => {
    const { dates, skipped } = check(draft({ dueDate: "2027-03-28", dueTime: "02:30" }));
    expect(skipped).toEqual([{ entered: "02:30", savedAs: "03:30" }]);
    expect(dates?.dueAt).toEqual(new Date("2027-03-28T01:30:00Z"));
    expect(check(draft({ dueDate: "2027-03-29", dueTime: "02:30" })).skipped).toEqual([]);
  });

  it("are found in the start too, also while the due time is still wrong", () => {
    const { dates, skipped } = check(draft({ dueTime: "1", start: { date: "2027-03-28", time: "02:15" } }));
    expect(dates).toBeNull();
    expect(skipped).toEqual([{ entered: "02:15", savedAs: "03:15" }]);
  });

  it("say the day where a whole one was skipped", () => {
    const { skipped } = checkDraft(draft({ dueDate: "2011-12-30", dueTime: "10:00" }), NO_DATES, "Pacific/Apia");
    expect(skipped).toEqual([{ entered: "10:00", savedAs: "2011-12-31, 10:00" }]);
  });
});

describe("the start time", () => {
  it("follows the due time on the same day, and is 09:00 on an earlier one, until it is typed", () => {
    const sameDay = draft({ dueTime: "17:00", start: { date: "2027-03-05", time: null } });
    expect(startTimeOf(sameDay)).toBe("17:00");
    expect(startTimeOf({ ...sameDay, dueTime: "18:00" })).toBe("18:00");
    expect(startTimeOf({ ...sameDay, start: { date: "2027-03-04", time: null } })).toBe("09:00");
    expect(startTimeOf({ ...sameDay, start: { date: "2027-03-05", time: "" } })).toBe("");
  });

  it("goes with the due time", () => {
    const timed = draft({ dueTime: "17:00", start: { date: "2027-03-04", time: "08:00" } });
    expect(check(withoutTime(timed)).dates).toEqual({ ...NO_DATES, dueDate: "2027-03-05", startDate: "2027-03-04" });
    expect(withoutTime(timed).start?.time).toBeNull();
  });
});

describe("typing a phrase as the due date", () => {
  // Wednesday, 3 March 2027, 10:00 in Budapest.
  const context = { now: at("2027-03-03", "10:00"), timeZone: ZONE, weekStart: 1 } as const;
  const type = (from: DateDraft, ...texts: string[]) =>
    texts.reduce((value, text) => typeDueDate(value, text, context), from);
  const meaning = (value: DateDraft) => phraseDates(value, NO_DATES, ZONE);

  it("can be a repeat, which goes away with its words", () => {
    const typed = typeDueDate(draft(), "every monday 5pm", context, true);
    expect(typed).toMatchObject({ dueDate: "every monday 5pm", phraseDay: "2027-03-08", dueTime: "17:00" });
    expect(typed.rule).toMatchObject({ freq: "weekly", weekdays: ["MO"] });
    expect(check(typed).dates).toEqual({ ...NO_DATES, dueAt: at("2027-03-08", "17:00"), timeZone: ZONE });
    expect(withoutTime(typed).rule).toEqual(typed.rule);

    expect(typeDueDate(typed, "monday", context, true)).toMatchObject({ rule: undefined, dueTime: null });
    expect(pickDueDay(typed, "2027-03-09")).toMatchObject({ rule: undefined, dueTime: "17:00" });
  });

  it("is no repeat for a task that cannot take one, and leaves the time alone", () => {
    const typed = typeDueDate(draft({ dueTime: "08:00" }), "every monday 5pm", context);
    expect(typed).toMatchObject({ isRuleRefused: true, rule: undefined, phraseDay: undefined, dueTime: "08:00" });
    expect(check(typed).dates).toBeNull();
    expect(typeDueDate(typed, "monday", context).isRuleRefused).toBeUndefined();
  });

  it("gives the day, and fills in the time", () => {
    const allDay = type(draft(), "friday");
    expect(allDay).toMatchObject({ dueDate: "friday", dueTime: null });
    expect(check(allDay).dates).toEqual({ ...NO_DATES, dueDate: "2027-03-05" });
    const timed = type(draft(), "tomorrow 5pm");
    expect(timed).toMatchObject({ dueDate: "tomorrow 5pm", dueTime: "17:00" });
    expect(check(timed).dates).toEqual({ ...NO_DATES, dueAt: at("2027-03-04", "17:00"), timeZone: ZONE });
    expect(meaning(timed)).toEqual(check(timed).dates);
  });

  it("still takes a plain date, which needs no explanation", () => {
    const plain = type(draft(), "tomorrow", " 2027-04-01 ");
    expect(dueDayOf(plain)).toBe("2027-04-01");
    expect(meaning(plain)).toBeNull();
  });

  it.each(["", "soon", "every friday", "2027-02-30"])("“%s” is no date", (text) => {
    const typed = type(draft(), "tomorrow", text);
    expect(dueDayOf(typed)).toBeUndefined();
    expect(meaning(typed)).toBeNull();
    expect(check(typed).errors).toEqual({ dueDate: DATE_ERROR });
  });

  it("takes its time away again with the words, and brings back the one from before", () => {
    expect(type(draft(), "tomorrow 5:30", "tomorrow 5:30p", "tomorrow 5:30pm")).toMatchObject({ dueTime: "17:30" });
    expect(type(draft(), "tomorrow 5pm", "tomorrow").dueTime).toBeNull();
    expect(type(draft({ dueTime: "09:00" }), "tomorrow 5pm", "tomorrow 6pm", "tomorrow").dueTime).toBe("09:00");
    expect(type(draft({ dueTime: "09:00" }), "tomorrow").dueTime).toBe("09:00");
  });

  it("does not take away a time that was typed in its own field, or kept with another day", () => {
    const changed = { ...type(draft(), "tomorrow 5pm"), dueTime: "18:00" };
    expect(meaning(changed)?.dueAt).toEqual(at("2027-03-04", "18:00"));
    expect(type(changed, "friday").dueTime).toBe("18:00");
    const picked = pickDueDay(type(draft(), "tomorrow 5pm"), "2027-03-09");
    expect(check(picked).dates?.dueAt).toEqual(at("2027-03-09", "17:00"));
    expect(type(picked, "friday").dueTime).toBe("17:00");
  });

  it("shows the day alone while the time is wrong or removed", () => {
    const timed = type(draft(), "tomorrow 5pm");
    for (const value of [{ ...timed, dueTime: "1" }, withoutTime(timed)]) {
      expect(meaning(value)).toEqual({ ...NO_DATES, dueDate: "2027-03-04" });
    }
  });

  it("counts for the start on the same day", () => {
    const start = { date: "2027-03-04", time: null };
    expect(startTimeOf({ ...type(draft(), "tomorrow 5pm"), start })).toBe("17:00");
  });

  it("keeps the moment of “in 30 minutes” while the clocks show a time twice", () => {
    const now = new Date("2027-10-31T00:40:00Z");
    const typed = typeDueDate(draft(), "in 30 minutes", { ...context, now });
    expect(typed.dueTime).toBe("02:10");
    expect(check(typed).dates?.dueAt).toEqual(new Date("2027-10-31T01:10:00Z"));
  });
});
