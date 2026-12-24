import { expect, it } from "vitest";
import allDay from "../../../../contracts/test-vectors/recurrence/all-day.json";
import canonical from "../../../../contracts/test-vectors/recurrence/canonical.json";
import example from "../../../../contracts/test-vectors/recurrence/example.json";
import firstDate from "../../../../contracts/test-vectors/recurrence/first-date.json";
import next from "../../../../contracts/test-vectors/recurrence/next.json";
import refused from "../../../../contracts/test-vectors/recurrence/refused.json";
import timed from "../../../../contracts/test-vectors/recurrence/timed.json";
import { localToInstant } from "@/lib/dates/zoned";
import { describeInMachineZones } from "@/test/machine-zones";
import { firstFittingDate, LAST_DATE, nextOccurrence, occurrencesInRange } from "./occurrences";
import type { RepeatRule } from "./rule";
import { parseRule, writeRule } from "./rule-text";

function ruleOf(text: string): RepeatRule {
  const parsed = parseRule(text);
  if (!parsed.ok) throw new Error(`Refused: ${text}`);
  return parsed.rule;
}

function instantsInRange(input: { rrule: string; dtstartLocal: string; tz: string }, from: string, to: string): Date[] {
  const [startsOn, time] = [input.dtstartLocal.slice(0, 10), input.dtstartLocal.slice(11, 16)];
  const dates = occurrencesInRange({ rule: ruleOf(input.rrule), startsOn }, from, to);
  return dates.map((date) => localToInstant({ date, time }, input.tz).instant);
}

const toDates = (texts: string[]) => texts.map((text) => new Date(text));

describeInMachineZones("shared cases for repeat rules", () => {
  it.each(example.cases)("example: $name", ({ input, expected }) => {
    const from = input.dtstartLocal.slice(0, 10);
    const rule = `${input.rrule};COUNT=${input.count}`;

    expect(instantsInRange({ ...input, rrule: rule }, from, LAST_DATE)).toEqual(toDates(expected.occurrencesUtc));
  });

  it.each(allDay.cases)("all-day: $name", ({ input, expected }) => {
    const repeat = { rule: ruleOf(input.rrule), startsOn: input.startDate };

    expect(occurrencesInRange(repeat, input.from, input.to)).toEqual(expected.dates);
    expect(firstFittingDate(repeat.rule, input.startDate)).toBe(input.startDate);
  });

  it.each(timed.cases)("timed: $name", ({ input, expected }) => {
    expect(instantsInRange(input, input.from, input.to)).toEqual(toDates(expected.occurrencesUtc));
  });

  it.each(next.cases)("next: $name", ({ input, expected }) => {
    const repeat = { rule: ruleOf(input.rrule), startsOn: input.startDate };

    expect(nextOccurrence(repeat, input.completed, input.today)).toBe(expected.next);
  });

  it.each(firstDate.cases)("first date: $name", ({ input, expected }) => {
    expect(firstFittingDate(ruleOf(input.rrule), input.date)).toBe(expected.startDate);
  });

  it.each(refused.cases)("refused: $name", ({ input }) => {
    expect(parseRule(input.rrule)).toEqual({ ok: false, error: "invalid" });
  });

  it.each(canonical.cases)("canonical: $name", ({ input, expected }) => {
    expect(writeRule(ruleOf(input.rrule))).toBe(expected.canonical);
    expect(ruleOf(expected.canonical)).toEqual(ruleOf(input.rrule));
  });
});
