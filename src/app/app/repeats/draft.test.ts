import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_COUNT, MAX_INTERVAL, monthDayOf, type RepeatRule, WEEKDAYS, yearDayOf } from "@/modules/recurrence/domain/rule";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { on, ruleOf } from "@/modules/tasks/domain/repeat-test-data";
import { checkDraft, choicesFor, draftOf, newDraft, type RepeatDraft, toggleWeekday } from "./draft";

/** A Thursday, the first one in its month. */
const THURSDAY = on(4);
const textOf = (draft: RepeatDraft, date = THURSDAY, stored: RepeatRule | null = null) => {
  const { rule, errors } = checkDraft(draft, { date, weekStart: 1, stored });
  return rule ? writeRule(rule) : errors;
};
const custom = (change: Partial<RepeatDraft>, date = THURSDAY) => ({ ...newDraft(date), choice: "custom" as const, ...change });

describe("the ready-made choices", () => {
  it("come from the due date", () => {
    expect(choicesFor(THURSDAY, null).map(({ label }) => label)).toEqual([
      "Every day",
      "Monday to Friday",
      "Every week on Thursday",
      "Every month on the 4th",
      "Every year on 4 March",
      "Custom",
    ]);
    const labels = (date: string) => choicesFor(date, null).map(({ label }) => label);
    expect(labels("2027-01-30")).toContain("Every month on the 30th, or the last day of a shorter month");
    expect(labels("2028-02-29")).toContain("Every year on the last day of February");
  });

  it("start with every week, and each is a rule", () => {
    const draft = newDraft(THURSDAY);
    expect(textOf(draft)).toBe("FREQ=WEEKLY;BYDAY=TH");
    const rules = (["daily", "workdays", "monthly", "yearly"] as const).map((choice) => textOf({ ...draft, choice }));
    expect(rules).toEqual(["FREQ=DAILY", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", "FREQ=MONTHLY;BYMONTHDAY=4", "FREQ=YEARLY"]);
    expect(textOf({ ...newDraft("2028-02-29"), choice: "yearly" }, "2028-02-29")).toBe("FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1");
  });
});

describe("a custom rule", () => {
  it.each<[Partial<RepeatDraft>, string]>([
    [{ interval: "3", unit: "daily" }, "FREQ=DAILY;INTERVAL=3"],
    [{ interval: " 2 ", unit: "weekly", weekdays: ["TH", "MO"] }, "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH"],
    [{ unit: "monthly", month: "day", day: "15" }, "FREQ=MONTHLY;BYMONTHDAY=15"],
    [{ unit: "monthly", month: "day", day: "30" }, "FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1"],
    [{ unit: "monthly", month: "weekday", nth: 1, weekday: "TH" }, "FREQ=MONTHLY;BYDAY=1TH"],
    [{ unit: "monthly", month: "weekday", nth: -1, weekday: "FR" }, "FREQ=MONTHLY;BYDAY=-1FR"],
    [{ unit: "monthly", month: "lastDay" }, "FREQ=MONTHLY;BYMONTHDAY=-1"],
    [{ unit: "monthly", month: "lastWorkingDay" }, "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1"],
    [{ unit: "yearly", interval: "4" }, "FREQ=YEARLY;INTERVAL=4"],
    [{ unit: "daily", end: "count", count: "5" }, "FREQ=DAILY;COUNT=5"],
    [{ unit: "daily", end: "until", until: on(4) }, "FREQ=DAILY;UNTIL=20270304"],
  ])("%j is %s", (change, text) => {
    expect(textOf(custom(change))).toBe(text);
  });

  it("begins with what fits the date", () => {
    expect(newDraft(THURSDAY)).toMatchObject({ day: "4", nth: 1, weekday: "TH", weekdays: ["TH"] });
    expect(newDraft(on(31))).toMatchObject({ day: "31", nth: -1, weekday: "WE" });
  });

  it("keeps at least one weekday", () => {
    const draft = newDraft(THURSDAY);
    expect(toggleWeekday(draft, "TH").weekdays).toEqual(["TH"]);
    const both = toggleWeekday(draft, "MO");
    expect(textOf({ ...both, choice: "custom" })).toBe("FREQ=WEEKLY;BYDAY=MO,TH");
    expect(toggleWeekday(both, "TH").weekdays).toEqual(["MO"]);
  });
});

describe("another first day of the week in the settings", () => {
  const stored = ruleOf("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU;WKST=SU");
  const draft = draftOf(stored, on(7));

  it("does not move the dates when only the end changes", () => {
    expect(textOf(draft, on(7), stored)).toBe(writeRule(stored));
    expect(textOf({ ...draft, end: "count", count: "5" }, on(7), stored)).toBe("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU;WKST=SU;COUNT=5");
  });

  it("counts for a rule with other weekdays", () => {
    expect(textOf(toggleWeekday(draft, "TU"), on(7), stored)).toBe("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TU,SU");
  });
});

describe("what is wrong", () => {
  const NUMBER = "Enter a number from 1 to 999.";
  it.each<[Partial<RepeatDraft>, object]>([
    [{ interval: "0" }, { interval: NUMBER }],
    [{ interval: "1.5" }, { interval: NUMBER }],
    [{ interval: "" }, { interval: NUMBER }],
    [{ interval: "1000" }, { interval: NUMBER }],
    [{ unit: "monthly", day: "32" }, { day: "Enter a day from 1 to 31." }],
    [{ end: "count", count: "x" }, { count: NUMBER }],
    [{ end: "until", until: "soon" }, { until: "Enter a valid date between 1970 and 2099." }],
    [{ end: "until", until: on(3) }, { until: "The end must be on or after the first date." }],
    // The first Monday from this Thursday on is the 8th.
    [{ weekdays: ["MO"], end: "until", until: on(7) }, { until: "The end must be on or after the first date." }],
    [{ interval: "0", end: "count", count: "0" }, { interval: NUMBER, count: NUMBER }],
  ])("%j", (change, errors) => {
    expect(textOf(custom(change))).toEqual(errors);
  });

  it("is not said about fields that are not there", () => {
    expect(textOf({ ...newDraft(THURSDAY), interval: "x", day: "x", count: "x", until: "x" })).toBe("FREQ=WEEKLY;BYDAY=TH");
    expect(textOf(custom({ unit: "monthly", month: "lastDay", day: "x" }))).toBe("FREQ=MONTHLY;BYMONTHDAY=-1");
  });
});

describe("a stored rule", () => {
  const choiceOf = (text: string, date = THURSDAY) => draftOf(ruleOf(text), date).choice;

  it("opens as the ready-made choice that it is, or as a custom one", () => {
    expect(choiceOf("FREQ=DAILY;COUNT=3")).toBe("daily");
    expect(choiceOf("FREQ=WEEKLY;BYDAY=TH")).toBe("weekly");
    expect(choiceOf("FREQ=WEEKLY")).toBe("weekly");
    expect(choiceOf("FREQ=WEEKLY;BYDAY=FR")).toBe("custom");
    expect(choiceOf("FREQ=MONTHLY;BYDAY=1TH")).toBe("custom");
    expect(choiceOf("FREQ=YEARLY")).toBe("yearly");
    expect(draftOf(ruleOf("FREQ=DAILY;UNTIL=20270630"), THURSDAY)).toMatchObject({ end: "until", until: "2027-06-30" });
  });

  it("is a choice of its own if the fields cannot show it", () => {
    const rule = ruleOf("FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=31;COUNT=4");
    const draft = draftOf(rule, on(31));
    expect(draft).toMatchObject({ choice: "stored", end: "count", count: "4" });
    expect(choicesFor(on(31), rule)[0]).toEqual({
      value: "stored",
      label: "Every 2 months on the 31st, only in months that have it",
    });
    expect(textOf({ ...draft, end: "never" }, on(31), rule)).toBe("FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=31");
  });

  it("comes back from the fields as it was", () => {
    const date = fc.integer({ min: 1, max: 28 }).map(on);
    const pattern = fc.oneof(
      fc.constant({ freq: "daily" as const }),
      fc.subarray([...WEEKDAYS.slice(1), WEEKDAYS[0]], { minLength: 1 }).map((weekdays) => ({ freq: "weekly" as const, weekdays })),
      fc.integer({ min: 1, max: 31 }).map((day) => ({ freq: "monthly" as const, on: monthDayOf(on(day)) })),
      fc
        .record({ nth: fc.constantFrom(1 as const, 2 as const, 3 as const, 4 as const, -1 as const), weekday: fc.constantFrom(...WEEKDAYS) })
        .map((day) => ({ freq: "monthly" as const, on: { kind: "weekday" as const, ...day } })),
      fc.constant({ freq: "monthly" as const, on: { kind: "lastWorkingDay" as const } }),
      fc.constant({ freq: "yearly" as const, on: yearDayOf(THURSDAY) }),
    );
    const end = fc.oneof(
      fc.constant({ kind: "never" as const }),
      fc.integer({ min: 1, max: MAX_COUNT }).map((count) => ({ kind: "count" as const, count })),
      fc.constant({ kind: "until" as const, date: "2030-01-01" }),
    );
    const rules = fc.record({ pattern, end, interval: fc.integer({ min: 1, max: MAX_INTERVAL }) });
    fc.assert(
      fc.property(rules, date, ({ pattern: what, ...rest }, from) => {
        const rule: RepeatRule = { ...what, ...rest, weekStart: 1 };
        const draft = draftOf(rule, from);
        expect(draft.choice).not.toBe("stored");
        expect(textOf(draft, from, rule)).toBe(writeRule(rule));
      }),
    );
  });
});
