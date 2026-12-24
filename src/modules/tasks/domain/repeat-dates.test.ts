import { expect, it } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { describeInMachineZones } from "@/test/machine-zones";
import { allDay, BUDAPEST, dates, moved, on, ruleOf, series, timed } from "./repeat-test-data";
import { moveOn, startOfRepeat, type StoredRepeat } from "./repeats";
import { NO_DATES, type TaskDates, wrongDateFields } from "./schedule";

const NEW_YORK = "America/New_York";

/** The dates of the occurrences after this one, each completed on its day. */
function datesAfter(date: string, shape: Partial<StoredRepeat>, count = 1): (TaskDates | undefined)[] {
  let state = series("FREQ=DAILY", { startsOn: date, repeatsFrom: date, ...shape });
  return Array.from({ length: count }, (_, index) => {
    const done = addDays(date, index);
    const result = moveOn(state, done, "completed", { date: done, timeZone: BUDAPEST });
    state = { ...state, ...result };
    return result.next?.dates;
  });
}

describeInMachineZones("the next dates of a timed task", () => {
  it("keep their clock time when the clocks change, and their start on the day before", () => {
    const shape = { clockTime: "09:00", timeZone: BUDAPEST, startDaysBefore: 1, startTime: "20:30" };
    expect(datesAfter("2027-03-27", shape)).toEqual([timed("2027-03-28T07:00:00Z", "2027-03-27T19:30:00Z")]);
  });

  it("go back to their own time after a day on which it is skipped, the start too", () => {
    const shape = { clockTime: "02:45", timeZone: BUDAPEST, startDaysBefore: 0, startTime: "02:30" };
    expect(datesAfter("2027-03-27", shape, 2)).toEqual([
      timed("2027-03-28T01:45:00Z", "2027-03-28T01:30:00Z"),
      timed("2027-03-29T00:45:00Z", "2027-03-29T00:30:00Z"),
    ]);
  });

  it("never start after they are due, also when only the start is in the gap", () => {
    const shape = { clockTime: "03:00", timeZone: BUDAPEST, startDaysBefore: 0, startTime: "02:30" };
    const after = datesAfter("2027-03-27", shape, 2);
    expect(after).toEqual([
      timed("2027-03-28T01:00:00Z", "2027-03-28T01:00:00Z"),
      timed("2027-03-29T01:00:00Z", "2027-03-29T00:30:00Z"),
    ]);
    for (const each of after) expect(each && wrongDateFields(each)).toEqual([]);
  });

  it.each([
    // 23:00 on 1 March in Los Angeles is 2 March in Auckland, and 09:00 on 2 March in Auckland is 1 March in Los Angeles.
    ["America/Los_Angeles", "23:00", "Pacific/Auckland", on(3), "2027-03-03T07:00:00Z"],
    ["Pacific/Auckland", "09:00", "America/Los_Angeles", on(2), "2027-03-02T20:00:00Z"],
  ])("count today in the zone of the user: a task in %s at %s", (timeZone, clockTime, userZone, date, expected) => {
    const result = moveOn(series("FREQ=DAILY", { clockTime, timeZone }), on(1), "completed", { date, timeZone: userZone });
    expect(result.next?.dates).toEqual(timed(expected, undefined, timeZone));
  });

  it("come before or after one that was moved to the same day, by the time", () => {
    const nextWith = (movedTo: string) => {
      const touched = [moved(on(5), timed(movedTo))];
      const daily = series("FREQ=DAILY", { clockTime: "09:00", timeZone: BUDAPEST, touched });
      return moveOn(daily, on(1), "completed", { date: on(1), timeZone: BUDAPEST }).next?.originalDate;
    };
    expect(nextWith("2027-03-02T07:00:00Z")).toBe(on(5));
    expect(nextWith("2027-03-02T09:00:00Z")).toBe(on(2));
  });
});

describeInMachineZones("after a moved occurrence", () => {
  const timedShape = { clockTime: "09:00", timeZone: BUDAPEST, startDaysBefore: 1, startTime: "18:00" };
  const allDayShape = { startDaysBefore: 2 };
  const timedNext = timed("2027-03-15T08:00:00Z", "2027-03-14T17:00:00Z");
  const allDayNext = dates({ startDate: on(13), dueDate: on(15) });

  it.each<[string, Partial<StoredRepeat>, TaskDates, TaskDates]>([
    ["with another length", timedShape, timed("2027-03-09T08:00:00Z", "2027-03-09T07:00:00Z"), timedNext],
    ["without a start", timedShape, timed("2027-03-09T08:00:00Z"), timedNext],
    ["in another zone", timedShape, timed("2027-03-09T14:00:00Z", "2027-03-09T13:00:00Z", NEW_YORK), timedNext],
    ["that became all-day", timedShape, dates({ startDate: on(8), dueDate: on(9) }), timedNext],
    ["that became timed", allDayShape, timed("2027-03-09T08:00:00Z", "2027-03-09T07:00:00Z"), allDayNext],
    ["of an all-day task without its start", allDayShape, allDay(on(9)), allDayNext],
  ])("%s, the later ones are as the task was made", (_what, shape, movedTo, expected) => {
    const weekly = series("FREQ=WEEKLY", { ...shape, touched: [moved(on(8), movedTo)] });
    const first = moveOn(weekly, on(1), "completed", { date: on(1), timeZone: BUDAPEST });
    expect(first.next).toEqual({ originalDate: on(8), dates: movedTo });

    const second = moveOn({ ...weekly, ...first }, on(8), "completed", { date: on(9), timeZone: BUDAPEST });

    expect(second.next).toEqual({ originalDate: on(15), dates: expected });
  });
});

describeInMachineZones("startOfRepeat", () => {
  it("keeps dates that fit, and says what later ones have besides their day", () => {
    const row = timed("2027-03-05T16:00:00Z", "2027-03-04T15:00:00Z");
    const shape = { clockTime: "17:00", timeZone: BUDAPEST, startDaysBefore: 1, startTime: "16:00" };
    expect(startOfRepeat(ruleOf("FREQ=WEEKLY"), row)).toEqual({ startsOn: on(5), shape, dates: row });
  });

  it("moves the due date to the first one that fits, and the start with it", () => {
    const row = dates({ startDate: on(1), dueDate: on(3) });
    expect(startOfRepeat(ruleOf("FREQ=WEEKLY;BYDAY=MO"), row)).toEqual({
      startsOn: on(8),
      shape: { clockTime: null, timeZone: null, startDaysBefore: 2, startTime: null },
      dates: dates({ startDate: on(6), dueDate: on(8) }),
    });
    expect(startOfRepeat(ruleOf("FREQ=MONTHLY;BYMONTHDAY=-1"), timed("2027-03-05T16:00:00Z"))).toEqual({
      startsOn: on(31),
      shape: { clockTime: "17:00", timeZone: BUDAPEST, startDaysBefore: null, startTime: null },
      dates: timed("2027-03-31T15:00:00Z"),
    });
  });

  it("refuses a task without a date, and a rule that ends before it starts", () => {
    expect(startOfRepeat(ruleOf("FREQ=DAILY"), NO_DATES)).toBeNull();
    expect(startOfRepeat(ruleOf("FREQ=WEEKLY;BYDAY=MO;UNTIL=20270307"), allDay(on(3)))).toBeNull();
  });
});
