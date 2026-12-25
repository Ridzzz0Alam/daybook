import { describe, expect, it } from "vitest";
import { allDay, BUDAPEST, on, ruleOf, stored, timed } from "@/modules/tasks/domain/repeat-test-data";
import type { DateContext } from "../dates/date-text";
import { changedFromMessage, completedMessage, dateList, dueAgainMessage, endsMessage, movedMessage, nextDatesText, repeatsMessage, ruleText, skippedMessage, splitMessage } from "./repeat-text";

const context: DateContext = { now: new Date("2027-03-03T11:00:00Z"), timeZone: BUDAPEST, weekStart: 1, locale: "en-GB" };
const open = (day: number) => ({ ...allDay(on(day)), completedAt: null });
const done = (day: number) => ({ ...allDay(on(day)), completedAt: context.now });

describe("after completing", () => {
  it("says which date is next", () => {
    expect(completedMessage("Water plants", open(4), open(11), false, context)).toBe("Completed “Water plants”. Next: Thu 11 Mar.");
    expect(completedMessage("Water plants", open(1), open(3), false, context)).toBe("Completed “Water plants”. Next: Today.");
    const at = { ...timed("2027-03-03T16:00:00Z"), completedAt: null };
    expect(completedMessage("Call", open(1), at, false, context)).toBe("Completed “Call”. Next: Today, 17:00.");
  });

  it("says that it was the last one, or which later one it was", () => {
    expect(completedMessage("Water plants", open(4), done(4), false, context)).toBe("Completed “Water plants”. It was the last one.");
    expect(completedMessage("Water plants", open(18), open(4), true, context)).toBe("Completed “Water plants” for Thu 18 Mar.");
  });
});

it("says what was skipped and what is next", () => {
  expect(skippedMessage("Water plants", open(4), open(11), false, context)).toBe("Skipped Thu 4 Mar. Next: Thu 11 Mar.");
  expect(skippedMessage("Water plants", open(18), open(4), true, context)).toBe("Skipped Thu 18 Mar.");
  expect(skippedMessage("Water plants", open(4), done(4), false, context)).toBe(
    "Skipped Thu 4 Mar. It was the last one, so “Water plants” is completed.",
  );
  expect(dueAgainMessage("Water plants", open(4), context)).toBe("“Water plants” is due Thu 4 Mar again.");
});

it("says a rule in a sentence", () => {
  const repeat = { rule: ruleOf("FREQ=WEEKLY;BYDAY=TH"), startsOn: on(4) };
  expect(ruleText(repeat)).toBe("every week on Thursday");
  expect(repeatsMessage("Water plants", repeat)).toBe("“Water plants” repeats every week on Thursday.");
});

it("lists dates, with their times apart", () => {
  expect(dateList([allDay(on(4)), allDay(on(11))], context)).toBe("Thu 4 Mar, Thu 11 Mar");
  expect(dateList([timed("2027-03-04T16:00:00Z"), timed("2027-03-11T16:00:00Z")], context)).toBe("Thu 4 Mar, 17:00; Thu 11 Mar, 17:00");
});

describe("the dates after an occurrence", () => {
  const next = (rule: string, day: number, today = on(3)) => {
    const repeat = stored(rule, { startsOn: on(4), repeatsFrom: on(4), occurrenceDate: on(4) });
    return nextDatesText(repeat, { originalDate: on(day), dates: allDay(on(day)) }, { ...context, today });
  };

  it("are the two that follow", () => {
    expect(next("FREQ=WEEKLY;BYDAY=TH", 4)).toBe("Next: Thu 11 Mar, Thu 18 Mar");
    expect(next("FREQ=WEEKLY;BYDAY=TH", 11)).toBe("Next: Thu 18 Mar, Thu 25 Mar");
    expect(next("FREQ=WEEKLY;BYDAY=TH;COUNT=2", 4)).toBe("Next: Thu 11 Mar");
    expect(next("FREQ=WEEKLY;BYDAY=TH;COUNT=2", 11)).toBe("This is the last one.");
  });

  it("are not those that were missed", () => {
    expect(next("FREQ=WEEKLY;BYDAY=TH", 4, on(17))).toBe("Next: Thu 18 Mar, Thu 25 Mar");
  });
});

it("says what a moved date did", () => {
  const [from, to] = [allDay(on(4)), allDay(on(5))];
  expect(movedMessage(from, to, null, context)).toBe("Only Thu 4 Mar moved, to Fri 5 Mar.");
  expect(movedMessage(from, allDay(on(12)), open(11), context)).toBe("Only Thu 4 Mar moved, to Fri 12 Mar. Next: Thu 11 Mar.");
  expect(changedFromMessage("Water plants", to, context)).toBe("“Water plants” changed from Fri 5 Mar on.");
  expect(endsMessage("Water plants", from, context)).toBe("“Water plants” ends on Thu 4 Mar.");
});

it("says how a task was split", () => {
  expect(splitMessage("Water plants", allDay(on(11)), allDay(on(19)), context)).toBe(
    "“Water plants” now has two tasks: one until Thu 11 Mar, and one from Fri 19 Mar on.",
  );
});
