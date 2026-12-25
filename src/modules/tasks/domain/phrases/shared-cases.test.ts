import { expect, it } from "vitest";
import dates from "../../../../../contracts/test-vectors/phrases/dates.json";
import nothing from "../../../../../contracts/test-vectors/phrases/nothing.json";
import repeatTitles from "../../../../../contracts/test-vectors/phrases/repeat-titles.json";
import repeats from "../../../../../contracts/test-vectors/phrases/repeats.json";
import titles from "../../../../../contracts/test-vectors/phrases/titles.json";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { parseWeekStart } from "@/modules/settings/domain/settings";
import { describeInMachineZones } from "@/test/machine-zones";
import { NO_DATES, type TaskDates } from "../schedule";
import { findPhrase, readDates, readPhrase, type PhraseContext } from "./phrases";

function contextOf({ now, tz, weekStart }: { now: string; tz: string; weekStart: number }): PhraseContext {
  const parsed = parseWeekStart(weekStart);
  if (parsed === null) throw new Error(`Not a week start: ${weekStart}`);
  return { now: new Date(now), timeZone: tz, weekStart: parsed };
}

type ExpectedDates = { dueDate: string | null; dueAt: string | null; timeZone: string | null };

const datesOf = ({ dueDate, dueAt, timeZone }: ExpectedDates): TaskDates => ({
  ...NO_DATES,
  dueDate,
  dueAt: dueAt === null ? null : new Date(dueAt),
  timeZone,
});

describeInMachineZones("shared cases for date phrases", () => {
  it.each(dates.cases)("dates: $name", ({ input, expected }) => {
    const context = contextOf(input);

    expect(readDates(input.text, context)).toEqual(datesOf(expected));
    expect(findPhrase(input.text, context)).toBeNull();
    expect(findPhrase(`Pay rent ${input.text}`, context)).toMatchObject({ title: "Pay rent", dates: datesOf(expected) });
  });

  it.each(titles.cases)("titles: $name", ({ input, expected }) => {
    const found = findPhrase(input.text, contextOf(input));

    expect(found && input.text.slice(found.start, found.end)).toBe(expected.phrase);
    expect(found?.title ?? input.text).toBe(expected.title);
    expect(found?.dates ?? NO_DATES).toEqual(datesOf(expected));
  });

  it.each(repeats.cases)("repeats: $name", ({ input, expected }) => {
    const context = contextOf(input);
    const read = readPhrase(input.text, context);

    expect(read?.rule && writeRule(read.rule)).toBe(expected.rrule);
    expect(read?.dates).toEqual(datesOf(expected));
    expect(readDates(input.text, context)).toBeNull();
    expect(findPhrase(`Pay rent ${input.text}`, context)).toMatchObject({ title: "Pay rent", ...read });
  });

  it.each(repeatTitles.cases)("titles with a repeat: $name", ({ input, expected }) => {
    const found = findPhrase(input.text, contextOf(input));

    expect(found && input.text.slice(found.start, found.end)).toBe(expected.phrase);
    expect(found?.title ?? input.text).toBe(expected.title);
    expect(found?.rule ? writeRule(found.rule) : null).toBe(expected.rrule);
    expect(found?.dates ?? NO_DATES).toEqual(datesOf(expected));
  });

  it.each(nothing.cases)("nothing: $name", ({ input }) => {
    expect(findPhrase(input.text, contextOf(input))).toBeNull();
    expect(readPhrase(input.text, contextOf(input))).toBeNull();
  });
});
