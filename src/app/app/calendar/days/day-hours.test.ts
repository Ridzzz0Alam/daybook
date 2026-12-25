import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates/zoned";
import type { StoredTask } from "../../tasks/store/task-state";
import { row } from "../../tasks/store/test-tasks";
import { firstMinute, hoursOf, minuteOf, placeTasks, splitDay, startHour } from "./day-hours";

const BUDAPEST = "Europe/Budapest";
const SANTIAGO = "America/Santiago";
const LORD_HOWE = "Australia/Lord_Howe";

const at = (text: string, timeZone = BUDAPEST) => {
  const [date = "", time = ""] = text.split(" ");
  return localToInstant({ date, time }, timeZone).instant;
};
const timed = (id: string, dueAt: Date, startAt: Date | null = null) => row(id, { dueAt, startAt, timeZone: BUDAPEST });
const LOOK = { minHeight: 36, maxColumns: 5 };

describe("the hours of a day", () => {
  const times = (day: string, timeZone: string) => hoursOf(day, timeZone).hours.map(({ time }) => time);

  it("are 24 on most days", () => {
    const { minutes, hours } = hoursOf("2027-03-04", BUDAPEST);
    expect(minutes).toBe(1440);
    expect(hours).toHaveLength(24);
    expect(hours[9]).toEqual({ at: at("2027-03-04 09:00"), time: "09:00", top: 540, height: 60, isRepeated: false });
  });

  it("are 23 when the clocks go forward, without the one that is skipped", () => {
    expect(hoursOf("2027-03-28", BUDAPEST).minutes).toBe(1380);
    expect(times("2027-03-28", BUDAPEST)).toHaveLength(23);
    expect(times("2027-03-28", BUDAPEST).slice(0, 4)).toEqual(["00:00", "01:00", "03:00", "04:00"]);
  });

  it("are 25 when the clocks go back, and the repeated one is marked twice", () => {
    const { minutes, hours } = hoursOf("2027-10-31", BUDAPEST);
    expect(minutes).toBe(1500);
    expect(hours.slice(0, 5).map(({ time, isRepeated }) => `${time}${isRepeated ? "*" : ""}`)).toEqual([
      "00:00",
      "01:00",
      "02:00*",
      "02:00*",
      "03:00",
    ]);
    expect(hours[3]?.at).toEqual(new Date("2027-10-31T01:00:00Z"));
  });

  it("start at 01:00 where midnight is skipped", () => {
    expect(hoursOf("2027-09-05", SANTIAGO).minutes).toBe(1380);
    expect(times("2027-09-05", SANTIAGO).slice(0, 2)).toEqual(["01:00", "02:00"]);
    expect(times("2027-09-04", SANTIAGO)).toHaveLength(24);
  });

  it("can end with half an hour, where the clocks change by that", () => {
    const { minutes, hours } = hoursOf("2027-10-03", LORD_HOWE);
    expect(minutes).toBe(23.5 * 60);
    expect(hours).toHaveLength(24);
    expect(hours[2]?.time).toBe("02:30");
    expect(hours.at(-1)).toMatchObject({ time: "23:30", height: 30 });
  });
});

describe("what goes above the hours", () => {
  const night = timed("night", at("2027-03-06 10:00"), at("2027-03-04 22:00"));
  const split = (day: string, tasks: StoredTask[]) => {
    const { allDay, timed: inHours } = splitDay(tasks, day, BUDAPEST);
    return [allDay.map(({ id }) => id).join(), inHours.map(({ id }) => id).join()];
  };

  it("is all-day tasks, and timed ones on the days between their first and last", () => {
    const tasks = [row("slides", { dueDate: "2027-03-04" }), night];
    expect(split("2027-03-04", tasks)).toEqual(["slides", "night"]);
    expect(split("2027-03-05", [night])).toEqual(["night", ""]);
    expect(split("2027-03-06", [night])).toEqual(["", "night"]);
  });
});

describe("tasks in the hours", () => {
  const place = (tasks: StoredTask[], day = "2027-03-04", look = LOOK, timeZone = BUDAPEST) =>
    placeTasks(tasks, hoursOf(day, timeZone), look).map((box) => {
      const name = box.kind === "task" ? box.task.id : `+${box.hiddenCount} of ${box.tasks.map(({ id }) => id).join("")}`;
      return `${name}: ${box.top}+${box.height}, ${box.column}/${box.columns}`;
    });

  it("are at their moment, and as high as they are long", () => {
    expect(place([timed("a", at("2027-03-04 10:30"), at("2027-03-04 09:00"))])).toEqual(["a: 540+90, 0/1"]);
  });

  it("have a least height without a length, and stay in the day", () => {
    expect(place([timed("a", at("2027-03-04 12:00"))])).toEqual(["a: 720+36, 0/1"]);
    expect(place([timed("a", at("2027-03-04 12:00"), at("2027-03-04 12:00"))])).toEqual(["a: 720+36, 0/1"]);
    expect(place([timed("a", at("2027-03-04 23:50"))])).toEqual(["a: 1404+36, 0/1"]);
    expect(place([timed("a", at("2027-03-04 00:00"))])).toEqual(["a: 0+36, 0/1"]);
  });

  it("go to the end and from the beginning of the day over midnight", () => {
    const night = timed("a", at("2027-03-05 03:00"), at("2027-03-04 22:00"));
    expect(place([night])).toEqual(["a: 1320+120, 0/1"]);
    expect(place([night], "2027-03-05")).toEqual(["a: 0+180, 0/1"]);
    expect(place([timed("a", at("2027-03-05 00:00"), at("2027-03-04 22:00"))])).toEqual(["a: 1320+120, 0/1"]);
  });

  it("are placed by the time that passes when the clocks change", () => {
    expect(place([timed("a", at("2027-03-28 04:00"), at("2027-03-28 01:00"))], "2027-03-28")).toEqual(["a: 60+120, 0/1"]);
    const first = new Date("2027-10-31T00:30:00Z");
    const second = new Date("2027-10-31T01:30:00Z");
    expect(place([timed("first", first), timed("second", second)], "2027-10-31")).toEqual([
      "first: 150+36, 0/1",
      "second: 210+36, 0/1",
    ]);
    expect(place([timed("a", at("2027-09-05 01:00", SANTIAGO))], "2027-09-05", LOOK, SANTIAGO)).toEqual(["a: 0+36, 0/1"]);
  });

  it("are side by side when they are at the same time, the longer one first", () => {
    const nine = at("2027-03-04 09:00");
    expect(
      place([
        timed("c", at("2027-03-04 11:30"), at("2027-03-04 11:00")),
        timed("b", at("2027-03-04 10:00"), nine),
        timed("a", at("2027-03-04 11:00"), nine),
        timed("d", at("2027-03-04 10:45"), at("2027-03-04 10:00")),
      ]),
    ).toEqual(["a: 540+120, 0/2", "b: 540+60, 1/2", "d: 600+45, 1/2", "c: 660+36, 0/1"]);
  });

  it("make room for each other when only their heights overlap", () => {
    const close = [timed("a", at("2027-03-04 12:00")), timed("b", at("2027-03-04 12:40"))];
    expect(place(close)).toEqual(["a: 720+36, 0/1", "b: 760+36, 0/1"]);
    expect(place(close, "2027-03-04", { minHeight: 44, maxColumns: 3 })).toEqual(["a: 720+44, 0/2", "b: 760+44, 1/2"]);
  });

  it("are counted in the last column when there are too many", () => {
    const tasks = ["a", "b", "c", "d"].map((id) => timed(id, at("2027-03-04 10:00"), at("2027-03-04 09:00")));
    expect(place(tasks.slice(0, 3), "2027-03-04", { minHeight: 44, maxColumns: 3 })).toEqual([
      "a: 540+60, 0/3",
      "b: 540+60, 1/3",
      "c: 540+60, 2/3",
    ]);
    const [, , more] = placeTasks(tasks, hoursOf("2027-03-04", BUDAPEST), { minHeight: 44, maxColumns: 3 });
    expect(place(tasks, "2027-03-04", { minHeight: 44, maxColumns: 3 })).toEqual([
      "a: 540+60, 0/3",
      "b: 540+60, 1/3",
      "+2 of abcd: 540+60, 2/3",
    ]);
    expect(more).toMatchObject({ kind: "more", at: at("2027-03-04 09:00") });
  });

  it("are all there or counted, inside the day, and never on top of each other", () => {
    const anyTask = fc.record({ start: fc.integer({ min: 0, max: 1499 }), length: fc.integer({ min: 0, max: 400 }) });
    const anyDay = fc.constantFrom("2027-03-04", "2027-03-28", "2027-10-31");
    fc.assert(
      fc.property(fc.array(anyTask, { maxLength: 14 }), anyDay, fc.integer({ min: 2, max: 5 }), (shapes, day, maxColumns) => {
        const hours = hoursOf(day, BUDAPEST);
        const tasks = shapes.map(({ start, length }, index) => {
          const from = hours.start.getTime() + Math.min(start, hours.minutes - 1) * 60_000;
          return timed(`t${index}`, new Date(from + length * 60_000), new Date(from));
        });
        const boxes = placeTasks(tasks, hours, { minHeight: 44, maxColumns });
        const shown = boxes.flatMap((box) => (box.kind === "task" ? [box.task.id] : []));
        const hiddenCount = boxes.reduce((sum, box) => sum + (box.kind === "more" ? box.hiddenCount : 0), 0);
        expect(new Set(shown).size).toBe(shown.length);
        expect(shown.length + hiddenCount).toBe(tasks.length);
        for (const box of boxes) {
          expect(box.top).toBeGreaterThanOrEqual(0);
          expect(box.top + box.height).toBeLessThanOrEqual(hours.minutes);
          expect(box.column).toBeLessThan(box.columns);
          expect(box.columns).toBeLessThanOrEqual(maxColumns);
          for (const other of boxes) {
            const isApart =
              other === box ||
              other.top >= box.top + box.height ||
              box.top >= other.top + other.height ||
              (other.columns === box.columns && other.column !== box.column);
            expect(isApart).toBe(true);
          }
        }
      }),
    );
  });
});

describe("where the hours open", () => {
  const hours = hoursOf("2027-03-04", BUDAPEST);

  it("is an hour before now on this day", () => {
    expect(minuteOf(hours, at("2027-03-04 12:00"))).toBe(720);
    expect(firstMinute(hours, at("2027-03-04 12:00"), [])).toBe(660);
    expect(firstMinute(hours, at("2027-03-04 00:20"), [])).toBe(0);
  });

  it("is at 08:00 on another, or at the first task before that", () => {
    const early = timed("a", at("2027-03-04 06:30"));
    const now = at("2027-03-09 12:00");
    expect(firstMinute(hours, now, [])).toBe(480);
    expect(firstMinute(hours, now, [timed("b", at("2027-03-04 10:00"))])).toBe(480);
    expect(firstMinute(hours, now, [early])).toBe(390);
    expect(firstMinute(hoursOf("2027-03-28", BUDAPEST), now, [])).toBe(420);
  });

  it("begins the hours for the keyboard at the present one, or at 08:00", () => {
    expect(startHour(hours, at("2027-03-04 12:59"))).toBe(12);
    expect(startHour(hours, at("2027-03-04 23:30"))).toBe(23);
    expect(startHour(hours, at("2027-03-09 12:00"))).toBe(8);
    expect(startHour(hoursOf("2027-10-31", BUDAPEST), at("2027-03-09 12:00"))).toBe(9);
  });
});
