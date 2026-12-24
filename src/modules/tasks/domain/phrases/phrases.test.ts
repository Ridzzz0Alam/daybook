import fc from "fast-check";
import { expect, it } from "vitest";
import { describeInMachineZones } from "@/test/machine-zones";
import { wrongDateFields } from "../schedule";
import { findPhrase, readDates, type PhraseContext } from "./phrases";

const WEDNESDAY: PhraseContext = { now: new Date("2027-03-03T09:00:00Z"), timeZone: "Europe/Budapest", weekStart: 1 };

const contexts: fc.Arbitrary<PhraseContext> = fc.record({
  now: fc.date({ min: new Date("1970-01-02T00:00Z"), max: new Date("2099-12-31T23:59Z"), noInvalidDate: true }),
  timeZone: fc.constantFrom("UTC", "Europe/Budapest", "America/Santiago", "Australia/Lord_Howe", "Pacific/Auckland"),
  weekStart: fc.constantFrom(0, 1, 6),
});
/** Words that phrases are made of, so that random texts have many phrases and near misses. */
const words = fc.constantFrom(
  ..."today tomorrow noon next in on at last every week month day days weeks minute minutes friday sun tues thurs sept may march feb".split(" "),
  ..."0 1 2 5 29 31 999 1970 2027 2099 5pm 5:30pm 12am 12:30 9:00 24:00 5/3 2027-03-05 2100-01-01 am pm , . call Bob İ 🎂".split(" "),
);
const spaces = fc.constantFrom(" ", " ", "  ", "\t", "\u00a0", ", ", "");
const phraseLike = fc
  .array(fc.tuple(words, spaces), { maxLength: 12 })
  .map((pairs) => pairs.map(([word, space]) => word + space).join(""));
const texts = fc.oneof(phraseLike, fc.string({ unit: "binary", maxLength: 500 }), fc.string({ maxLength: 500 }));

const withoutSpaces = (text: string) => text.replaceAll(/\s/g, "");

describeInMachineZones("date phrases", () => {
  it("never throws, gives only possible dates, and takes only the phrase out of the title", () => {
    fc.assert(
      fc.property(texts, contexts, (text, context) => {
        const found = findPhrase(text, context);
        if (found === null) return;

        const [before, after] = [text.slice(0, found.start), text.slice(found.end)];
        const rest = before.trim() === "" ? after.replace(/^\s*[,.;:!?]+(?=\s)/, "") : after;
        expect(wrongDateFields(found.dates)).toEqual([]);
        expect(withoutSpaces(found.title)).toBe(withoutSpaces(before + rest));
        expect(found.title.length).toBeLessThan(text.length);
        expect(found.title).toBe(found.title.trim());
        expect(found.title).not.toBe("");
      }),
      { numRuns: 2000 },
    );
  });

  it("reads the phrase in a title as a date field does", () => {
    fc.assert(
      fc.property(texts, contexts, (text, context) => {
        const field = readDates(text, context);
        if (field !== null) expect(wrongDateFields(field)).toEqual([]);

        const found = findPhrase(text, context);
        if (found !== null) expect(readDates(text.slice(found.start, found.end), context)).toEqual(found.dates);
      }),
      { numRuns: 2000 },
    );
  });

  it.each(["every friday", "every fri and mon", "every tues", "every thurs 5pm", "every weekday at 8:30", "every 2 weeks 5pm", "every last friday", "every day until 30 june"])(
    "leaves a repeat alone: %s",
    (repeat) => {
      expect(findPhrase(`Water plants ${repeat}`, WEDNESDAY)).toBeNull();
      expect(readDates(repeat, WEDNESDAY)).toBeNull();
    },
  );

  it.each(["at 5", "30 feb", "in 2 hours", "last friday", "sun 5pm", "friday 5 march", "tues", "5pm tomorrow 6pm", "tomorrow."])(
    "refuses a date field that is not one phrase: %s",
    (text) => {
      expect(readDates(text, WEDNESDAY)).toBeNull();
    },
  );

  it.each([
    ["words", "tomorrow ".repeat(55)],
    ["impossible dates", "31 april ".repeat(55)],
    ["times and days", "at 5:30 pm on thurs ".repeat(25)],
    ["numbers", "1".repeat(500)],
    ["punctuation in one word", `${"!".repeat(499)}x`],
    ["spaces", `x${" ".repeat(498)}x`],
    ["the start of a phrase", "in 1 ".repeat(100)],
  ])("is quick for a title of 500 characters: %s", (_what, long) => {
    const text = long.slice(0, 500);
    const times = Array.from({ length: 10 }, () => {
      const started = performance.now();
      findPhrase(text, WEDNESDAY);
      return performance.now() - started;
    });

    // The fastest run, because other tests run at the same time. Usually about a millisecond.
    expect(Math.min(...times)).toBeLessThan(50);
  });
});
