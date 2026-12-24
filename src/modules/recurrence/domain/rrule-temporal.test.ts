import fc from "fast-check";
import { RRuleTemporal } from "rrule-temporal";
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { repeatsWithRange } from "@/test/repeat-rules";
import { LAST_DATE, occurrencesInRange, type Repeat } from "./occurrences";
import { writeRule } from "./rule-text";

/**
 * A second opinion from a library that knows all of RFC 5545. In UTC, because it leaves out times in a gap where Daybook
 * moves them forward (ADR 0014).
 */
function libraryDates({ rule, startsOn }: Repeat, from: string, to: string): string[] {
  const start = startsOn.replaceAll("-", "");
  const library = new RRuleTemporal({ rruleString: `DTSTART;TZID=UTC:${start}T000000\nRRULE:${writeRule(rule)}` });
  const last = to < LAST_DATE ? to : LAST_DATE;
  if (from > last) return [];
  const found = library.between(new Date(`${from}T00:00:00Z`), new Date(`${last}T00:00:00Z`), true);
  return found.map((date) => date.toString().slice(0, 10));
}

describe("compared with rrule-temporal", () => {
  it("random rules give the same dates", () => {
    fc.assert(
      fc.property(repeatsWithRange, ({ repeat, from, to }) => {
        expect(occurrencesInRange(repeat, from, to)).toEqual(libraryDates(repeat, from, to));
      }),
      { numRuns: 300 },
    );
  });

  it("random rules give the same first years", () => {
    fc.assert(
      fc.property(repeatsWithRange, ({ repeat }) => {
        const to = addDays(repeat.startsOn, 1500);

        expect(occurrencesInRange(repeat, repeat.startsOn, to)).toEqual(libraryDates(repeat, repeat.startsOn, to));
      }),
      { numRuns: 100 },
    );
  });
});
