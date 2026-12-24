import fc from "fast-check";
import { expect, it } from "vitest";
import { describeInMachineZones } from "@/test/machine-zones";
import { addDays, daysBetween, isValidDate, startOfWeek } from "./local-date";
import { instantToLocal, isValidTime, localToInstant, nextMidnight, rangeOfDays, startOfDay, todayIn } from "./zoned";

const zones = fc.constantFrom(
  "UTC",
  "Europe/Budapest",
  "America/New_York",
  "America/Santiago",
  "America/Havana",
  "Australia/Lord_Howe",
  "Asia/Kolkata",
  "Pacific/Auckland",
);
const LAST_DAY = daysBetween("1970-01-01", "2099-12-31");
const dates = fc.integer({ min: 0, max: LAST_DAY }).map((days) => addDays("1970-01-01", days));
const minutes = fc.integer({ min: 0, max: 24 * 60 - 1 });
const times = minutes.map((minute) => new Date(minute * 60_000).toISOString().slice(11, 16));
const instants = fc.date({ min: new Date("1970-01-02T00:00Z"), max: new Date("2099-12-30T00:00Z"), noInvalidDate: true });

describeInMachineZones("dates and times in a zone", () => {
  it("accepts only times written as HH:MM", () => {
    for (const time of ["00:00", "09:05", "23:59"]) expect(isValidTime(time)).toBe(true);
    for (const time of ["24:00", "12:60", "9:05", "09:05:00", "0905", "09:05\n", ""]) expect(isValidTime(time)).toBe(false);
  });

  it("leaves out seconds instead of rounding them", () => {
    expect(instantToLocal(new Date("2027-01-10T22:59:59.999Z"), "Europe/Budapest")).toEqual({
      date: "2027-01-10",
      time: "23:59",
    });
  });

  it("gives no time at all to a date that a zone left out", () => {
    // Samoa went from 29 to 31 December 2011, to the other side of the date line.
    const { start, end } = rangeOfDays("2011-12-30", "2011-12-30", "Pacific/Apia");

    expect(start).toEqual(new Date("2011-12-30T10:00Z"));
    expect(end).toEqual(start);
  });

  it("throws for an unknown zone or an impossible date", () => {
    expect(() => todayIn(new Date(0), "Mars/Olympus")).toThrow(RangeError);
    expect(() => startOfDay("2027-02-30", "UTC")).toThrow(RangeError);
  });

  it("gives back the same local time, unless it was moved forward", () => {
    fc.assert(
      fc.property(dates, times, zones, (date, time, zone) => {
        const { instant, moved } = localToInstant({ date, time }, zone);
        const shown = instantToLocal(instant, zone);

        if (moved) expect(`${shown.date} ${shown.time}` > `${date} ${time}`).toBe(true);
        else expect(shown).toEqual({ date, time });
      }),
    );
  });

  it("gives back the same instant, or an earlier one that shows the same time", () => {
    fc.assert(
      fc.property(instants, zones, (value, zone) => {
        const instant = new Date(Math.floor(value.getTime() / 60_000) * 60_000);
        const local = instantToLocal(instant, zone);
        const back = localToInstant(local, zone);

        expect(back.moved).toBe(false);
        expect(back.instant.getTime()).toBeLessThanOrEqual(instant.getTime());
        expect(instantToLocal(back.instant, zone)).toEqual(local);
      }),
    );
  });

  it("splits a range into days without gaps or overlaps", () => {
    fc.assert(
      fc.property(dates, fc.integer({ min: 0, max: 40 }), zones, (firstDay, length, zone) => {
        const range = rangeOfDays(firstDay, addDays(firstDay, length), zone);
        let reached = range.start;
        for (let index = 0; index <= length; index += 1) {
          const date = addDays(firstDay, index);
          const day = rangeOfDays(date, date, zone);
          expect(day.start).toEqual(reached);
          expect(day.end.getTime()).toBeGreaterThan(day.start.getTime());
          reached = day.end;
        }
        expect(reached).toEqual(range.end);
      }),
    );
  });

  it("puts every instant in the day it is called, until the next midnight", () => {
    fc.assert(
      fc.property(instants, zones, (now, zone) => {
        const today = todayIn(now, zone);
        const { start, end } = rangeOfDays(today, today, zone);

        expect(instantToLocal(now, zone).date).toBe(today);
        expect(start.getTime()).toBeLessThanOrEqual(now.getTime());
        expect(end.getTime()).toBeGreaterThan(now.getTime());
        expect(nextMidnight(now, zone)).toEqual(end);
        expect(todayIn(new Date(end.getTime() - 1), zone)).toBe(today);
        expect(todayIn(end, zone)).toBe(addDays(today, 1));
      }),
    );
  });

  it("keeps the order of days", () => {
    fc.assert(
      fc.property(dates, dates, zones, (left, right, zone) => {
        const order = Math.sign(daysBetween(right, left));

        expect(Math.sign(startOfDay(left, zone).getTime() - startOfDay(right, zone).getTime())).toBe(order);
        expect(left === right ? 0 : left > right ? 1 : -1).toBe(order);
      }),
    );
  });

  it("starts a week on the chosen weekday, at most six days back", () => {
    fc.assert(
      fc.property(dates, fc.constantFrom(0 as const, 1 as const, 6 as const), (date, weekStart) => {
        const first = startOfWeek(date, weekStart);

        expect(new Date(`${first}T00:00Z`).getUTCDay()).toBe(weekStart);
        expect(daysBetween(first, date)).toBeGreaterThanOrEqual(0);
        expect(daysBetween(first, date)).toBeLessThanOrEqual(6);
      }),
    );
  });

  it("accepts every date from 1970 to 2099 that it makes", () => {
    fc.assert(fc.property(dates, (date) => isValidDate(date)));
  });
});
