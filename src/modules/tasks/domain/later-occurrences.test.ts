import { describe, expect, it } from "vitest";
import { laterOccurrences, lastOccurrenceBefore, mayHaveLater, openOccurrencesFrom } from "./later-occurrences";
import { allDay, BUDAPEST, moved, on, over, series, stored } from "./repeat-test-data";

const march = { from: on(1), to: on(31) };
const daysIn = (...args: Parameters<typeof laterOccurrences>) =>
  laterOccurrences(...args).map(({ originalDate }) => Number(originalDate.slice(8)));

describe("later occurrences on some days", () => {
  it("are all that the rule gives there, without the current one", () => {
    const weekly = stored("FREQ=WEEKLY;BYDAY=MO");
    expect(daysIn(weekly, march, BUDAPEST)).toEqual([8, 15, 22, 29]);
    expect(daysIn(weekly, { from: on(9), to: on(22) }, BUDAPEST)).toEqual([15, 22]);
    expect(daysIn(weekly, { from: on(9), to: on(14) }, BUDAPEST)).toEqual([]);
  });

  it("begin today, also when the current one was missed", () => {
    expect(daysIn(stored("FREQ=DAILY"), { from: on(1), to: on(7) }, BUDAPEST, on(5))).toEqual([5, 6, 7]);
  });

  it("leave out what is over, and show a moved one on its new day", () => {
    const touched = [over(on(8)), over(on(15), "skipped"), moved(on(22), on(24))];
    const weekly = stored("FREQ=WEEKLY;BYDAY=MO", { touched });
    expect(laterOccurrences(weekly, march, BUDAPEST)).toEqual([
      { originalDate: on(22), dates: allDay(on(24)) },
      { originalDate: on(29), dates: allDay(on(29)) },
    ]);
    expect(daysIn(weekly, { from: on(22), to: on(22) }, BUDAPEST)).toEqual([]);
    expect(daysIn(weekly, { from: on(24), to: on(24) }, BUDAPEST)).toEqual([22]);
  });

  it("stop where the rule does", () => {
    expect(daysIn(stored("FREQ=WEEKLY;BYDAY=MO;COUNT=3"), march, BUDAPEST)).toEqual([8, 15]);
    expect(daysIn(stored("FREQ=WEEKLY;BYDAY=MO;UNTIL=20270322"), march, BUDAPEST)).toEqual([8, 15, 22]);
  });

  it("are there on every day from their start to when they are due", () => {
    const long = stored("FREQ=WEEKLY;BYDAY=MO", { startDaysBefore: 3 });
    expect(daysIn(long, { from: on(13), to: on(13) }, BUDAPEST)).toEqual([15]);
    expect(daysIn(long, { from: on(11), to: on(11) }, BUDAPEST)).toEqual([]);
  });

  it("go by the day in the zone of the user", () => {
    // 01:00 in Auckland is 13:00 on the day before in Budapest.
    const early = stored("FREQ=WEEKLY;BYDAY=MO", { clockTime: "01:00", timeZone: "Pacific/Auckland" });
    expect(daysIn(early, { from: on(7), to: on(7) }, BUDAPEST)).toEqual([8]);
    expect(daysIn(early, { from: on(8), to: on(8) }, BUDAPEST)).toEqual([]);
  });
});

describe("the next open occurrences", () => {
  const next = (...args: Parameters<typeof openOccurrencesFrom>) =>
    openOccurrencesFrom(...args).map(({ originalDate }) => Number(originalDate.slice(8)));

  it("are in the order of the dates that they have now", () => {
    const weekly = series("FREQ=WEEKLY;BYDAY=MO", { touched: [over(on(8)), moved(on(22), on(3))] });
    expect(next(weekly, { count: 3, timeZone: BUDAPEST })).toEqual([1, 22, 15]);
  });

  it("can begin after one of them, and never before today", () => {
    const daily = series("FREQ=DAILY");
    const after = { originalDate: on(2), dates: allDay(on(2)) };
    expect(next(daily, { count: 2, timeZone: BUDAPEST, after })).toEqual([3, 4]);
    expect(next(daily, { count: 2, timeZone: BUDAPEST, after, today: on(6) })).toEqual([6, 7]);
  });

  it("are fewer when the rule ends", () => {
    expect(next(series("FREQ=DAILY;COUNT=2"), { count: 3, timeZone: BUDAPEST })).toEqual([1, 2]);
    const after = { originalDate: on(2), dates: allDay(on(2)) };
    expect(next(series("FREQ=DAILY;COUNT=2"), { count: 3, timeZone: BUDAPEST, after })).toEqual([]);
  });
});

it("finds the last open occurrence before another one", () => {
  const weekly = stored("FREQ=WEEKLY;BYDAY=MO", { touched: [over(on(15))] });
  const from = { originalDate: on(22), dates: allDay(on(22)) };
  expect(lastOccurrenceBefore(weekly, from, BUDAPEST)?.originalDate).toBe(on(8));
  expect(lastOccurrenceBefore(weekly, { originalDate: on(1), dates: allDay(on(1)) }, BUDAPEST)).toBeNull();
});

it("says quickly whether there may be some on these days", () => {
  const weekly = stored("FREQ=WEEKLY;BYDAY=MO", { touched: [over(on(8))] });
  expect(mayHaveLater(weekly, { from: on(1), to: on(9) })).toBe(false);
  expect(mayHaveLater(weekly, { from: on(1), to: on(15) })).toBe(true);
  expect(mayHaveLater(stored("FREQ=WEEKLY;BYDAY=MO;COUNT=2"), { from: on(12), to: on(31) })).toBe(false);
  expect(mayHaveLater(stored("FREQ=WEEKLY;BYDAY=MO", { touched: [moved(on(8), on(30))] }), { from: on(30), to: on(30) })).toBe(true);
});
