import fc from "fast-check";
import { expect, it } from "vitest";
import { addDays, type LocalDate } from "@/lib/dates/local-date";
import { occurrencesInRange } from "@/modules/recurrence/domain/occurrences";
import { parseRule } from "@/modules/recurrence/domain/rule-text";
import { type ChangedRepeat, endBefore, moveOnly, startAgain } from "./change-repeats";
import { allDay, ruleOf } from "./repeat-test-data";
import { findOccurrence, moveOn, type Occurrence, seriesOf, startOfRepeat, type StoredRepeat } from "./repeats";
import type { TaskDates } from "./schedule";

const UTC = "UTC";
const START = "2027-03-01";

const day = fc.integer({ min: 0, max: 40 }).map((days) => addDays(START, days));
const newDates = fc.oneof(
  day.map(allDay),
  fc.record({ day, hour: fc.integer({ min: 0, max: 23 }) }).map(({ day, hour }): TaskDates => {
    return { ...allDay(day), dueDate: null, dueAt: new Date(`${day}T${String(hour).padStart(2, "0")}:00:00Z`), timeZone: UTC };
  }),
);
const rule = fc.constantFrom(
  "FREQ=DAILY",
  "FREQ=DAILY;INTERVAL=2;COUNT=12",
  "FREQ=DAILY;UNTIL=20270320",
  "FREQ=WEEKLY",
  "FREQ=WEEKLY;BYDAY=MO,TH",
  "FREQ=WEEKLY;BYDAY=TU;COUNT=4",
  "FREQ=MONTHLY;BYMONTHDAY=-1",
);
const step = fc.record({
  kind: fc.constantFrom("complete", "skip", "move", "move", "change", "change", "end"),
  /** Which open occurrence, counted from the current one. */
  nth: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 6 })),
  dates: newDates,
  rule: fc.option(rule),
  today: day,
});

/** The open occurrences in the order in which the user sees them, worked out by listing the dates of the rule until well after the current one. */
function openOnes(stored: StoredRepeat): Occurrence[] {
  const parsed = parseRule(stored.rule);
  if (!parsed.ok) throw new Error(`Cannot be read: ${stored.rule}`);
  const last = addDays(stored.repeatsFrom > stored.occurrenceDate ? stored.repeatsFrom : stored.occurrenceDate, 60);
  const byRule = occurrencesInRange({ rule: parsed.rule, startsOn: stored.startsOn }, START, last);
  const originals = new Set([...byRule, ...stored.touched.map((each) => each.originalDate)]);
  const series = seriesOf(stored);
  const open = [...originals].map((date) => findOccurrence(series, date)).filter((each) => typeof each === "object");
  // In UTC, an all-day date is just before the first minute of its day.
  const time = ({ dates: { dueDate, dueAt } }: Occurrence) => (dueAt ? dueAt.getTime() : Date.parse(dueDate ?? "") - 1);
  return open.sort((a, b) => time(a) - time(b) || (a.originalDate < b.originalDate ? -1 : 1));
}

it("after random changes, the task has the dates of its earliest open occurrence, and nothing completed is open", { timeout: 30_000 }, () => {
  fc.assert(
    fc.property(rule, newDates, fc.array(step, { maxLength: 12 }), (firstRule, firstDates, steps) => {
      const start = startOfRepeat(ruleOf(firstRule), firstDates);
      fc.pre(start !== null);
      const { startsOn, shape, dates } = start;
      const base = { rule: firstRule, startsOn, ...shape, repeatsFrom: startsOn, occurrenceDate: startsOn, touched: [] };
      let state: ChangedRepeat = { repeat: base, dates };
      const completed: LocalDate[] = [];

      const check = ({ repeat, dates }: ChangedRepeat) => {
        const [first] = openOnes(repeat);
        expect(first).toEqual({ originalDate: repeat.occurrenceDate, dates });
        for (const date of completed) expect(findOccurrence(seriesOf(repeat), date)).not.toBeTypeOf("object");
      };

      check(state);
      for (const { kind, nth, dates: to, rule: newRule, today: date } of steps) {
        const { repeat } = state;
        const today = { date, timeZone: UTC };
        const open = openOnes(repeat);
        const index = nth % open.length;
        const from = open[index];
        const current = open[0];
        if (!from || !current) throw new Error("There is always a current one");
        const isCurrent = from.originalDate === repeat.occurrenceDate;

        if (kind === "complete" || kind === "skip") {
          const how = kind === "complete" ? "completed" : "skipped";
          const after = moveOn(seriesOf(repeat), current.originalDate, how, today);
          if (!after.next) return;
          if (kind === "complete") completed.push(current.originalDate);
          const { next, repeatsFrom, touched } = after;
          state = { repeat: { ...repeat, repeatsFrom, touched, occurrenceDate: next.originalDate }, dates: next.dates };
        } else if (kind === "move") {
          state = moveOnly(repeat, from.originalDate, to, today);
          expect(findOccurrence(seriesOf(state.repeat), from.originalDate)).toMatchObject({ dates: to });
        } else if (kind === "change") {
          const change = { from, dates: to, rule: newRule ? ruleOf(newRule) : null, completed };
          const again = startAgain(repeat, change, UTC);
          if (!again) continue;
          check(again);
          if (isCurrent) state = again;
        }
        if (kind === "end" || kind === "change") {
          if (isCurrent) continue;
          state = { repeat: endBefore(repeat, from, UTC), dates: state.dates };
          const left = openOnes(state.repeat);
          expect(left.slice(0, index)).toEqual(open.slice(0, index));
          // Only one that the rule gave an earlier date, and that was moved behind, can still be there.
          for (const each of left.slice(index)) expect(state.repeat.touched).toContainEqual(expect.objectContaining(each.dates));
          expect(left.map((each) => each.originalDate)).not.toContain(from.originalDate);
        }
        check(state);
      }
    }),
    { numRuns: 100 },
  );
});
