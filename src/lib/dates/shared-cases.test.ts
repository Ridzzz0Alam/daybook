import { expect, it } from "vitest";
import days from "../../../contracts/test-vectors/timezones/days.json";
import example from "../../../contracts/test-vectors/timezones/example.json";
import localToUtc from "../../../contracts/test-vectors/timezones/local-to-utc.json";
import today from "../../../contracts/test-vectors/timezones/today.json";
import utcToLocal from "../../../contracts/test-vectors/timezones/utc-to-local.json";
import { describeInMachineZones } from "@/test/machine-zones";
import { instantToLocal, localToInstant, nextMidnight, rangeOfDays, todayIn, type LocalDateTime } from "./zoned";

/** The shared cases write seconds, which are always zero: Daybook's times are to the minute. */
function parseLocal(text: string): LocalDateTime {
  expect(text).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/);
  return { date: text.slice(0, 10), time: text.slice(11, 16) };
}

describeInMachineZones("shared time zone cases", () => {
  it.each(example.cases)("example: $name", ({ input, expected }) => {
    expect(localToInstant(parseLocal(input.local), input.tz).instant).toEqual(new Date(expected.utc));
  });

  it.each(localToUtc.cases)("local to UTC: $name", ({ input, expected }) => {
    const { instant, moved } = localToInstant(parseLocal(input.local), input.tz);

    expect(instant).toEqual(new Date(expected.utc));
    expect(instantToLocal(instant, input.tz)).toEqual(parseLocal(expected.local));
    expect(moved).toBe(expected.local !== input.local);
  });

  it.each(utcToLocal.cases)("UTC to local: $name", ({ input, expected }) => {
    expect(instantToLocal(new Date(input.utc), input.tz)).toEqual(parseLocal(expected.local));
  });

  it.each(days.cases)("days: $name", ({ input, expected }) => {
    expect(rangeOfDays(input.firstDay, input.lastDay, input.tz)).toEqual({
      start: new Date(expected.startUtc),
      end: new Date(expected.endUtc),
    });
  });

  it.each(today.cases)("today: $name", ({ input, expected }) => {
    const now = new Date(input.now);

    expect(todayIn(now, input.tz)).toBe(expected.date);
    expect(nextMidnight(now, input.tz)).toEqual(new Date(expected.nextMidnight));
  });
});
