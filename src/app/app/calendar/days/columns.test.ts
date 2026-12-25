import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, type LocalDate } from "@/lib/dates/local-date";
import { localToInstant } from "@/lib/dates/zoned";
import { tasksByDay } from "@/modules/tasks/domain/calendar";
import type { StoredTask } from "../../tasks/store/task-state";
import { row } from "../../tasks/store/test-tasks";
import { dayWhileLoading, daysIn, firstMinuteOf, hasOwnHours, hourForKey, openingHour, sideHours } from "./columns";
import { hoursOf, minuteOf, placeTasks, splitDay } from "./day-hours";
import { weekSlots } from "../month/month-slots";

const BUDAPEST = "Europe/Budapest";
const SANTIAGO = "America/Santiago";

const at = (text: string, timeZone = BUDAPEST) => {
  const [date = "", time = ""] = text.split(" ");
  return localToInstant({ date, time }, timeZone).instant;
};
const timed = (id: string, dueAt: Date, startAt: Date | null = null) => row(id, { dueAt, startAt, timeZone: BUDAPEST });

const week = (from: LocalDate, timeZone = BUDAPEST) => {
  const days = daysIn({ from, to: addDays(from, 6) });
  return { days, hours: days.map((day) => hoursOf(day, timeZone)) };
};

/** The tasks of a week as its columns have them: those in the hours, and the bars above. */
function columnsOf(tasks: StoredTask[], from: LocalDate, timeZone = BUDAPEST) {
  const { days, hours } = week(from, timeZone);
  const byDay = new Map(tasksByDay(tasks, { from, to: addDays(from, 6) }, timeZone).map(({ day, tasks }) => [day, tasks]));
  const parts = days.map((day) => splitDay(byDay.get(day) ?? [], day, timeZone));
  return {
    timed: parts.map((part, column) => {
      const day = hours[column];
      return day ? placeTasks(part.timed, day, { minHeight: 36, maxColumns: 2 }) : [];
    }),
    ...weekSlots(days, (day) => parts[days.indexOf(day)]?.allDay ?? [], timeZone),
  };
}

describe("the days of a range", () => {
  it("are all of them, in order", () => {
    expect(daysIn({ from: "2027-02-27", to: "2027-03-01" })).toEqual(["2027-02-27", "2027-02-28", "2027-03-01"]);
    expect(daysIn({ from: "2099-12-31", to: "2099-12-31" })).toEqual(["2099-12-31"]);
  });

  it("have the same weekday chosen while another week is on its way", () => {
    const shown = { from: "2027-03-01", to: "2027-03-07" };
    expect(dayWhileLoading("2027-03-04", shown, shown)).toBe("2027-03-04");
    expect(dayWhileLoading("2027-03-11", { from: "2027-03-08", to: "2027-03-14" }, shown)).toBe("2027-03-04");
    // The first and the last week are shorter.
    const last = { from: "2099-12-28", to: "2099-12-31" };
    expect(dayWhileLoading("2099-12-27", { from: "2099-12-21", to: "2099-12-27" }, last)).toBe("2099-12-31");
  });
});

describe("the hours at the side", () => {
  const texts = (from: LocalDate, timeZone: string) => sideHours(week(from, timeZone).hours).map(({ time }) => time);
  const own = (from: LocalDate, timeZone = BUDAPEST) => {
    const { days, hours } = week(from, timeZone);
    return days.filter((_, column) => hasOwnHours(hours[column] ?? hoursOf(from, timeZone), sideHours(hours)));
  };

  it("are those of an ordinary day, also if the first one is not", () => {
    const ordinary = hoursOf("2027-03-04", BUDAPEST).hours.map(({ time }) => time);
    expect(texts("2027-03-01", BUDAPEST)).toEqual(ordinary);
    expect(texts("2027-03-28", BUDAPEST)).toEqual(ordinary);
    expect(texts("2027-10-31", BUDAPEST)).toEqual(ordinary);
    expect(texts("2027-09-05", SANTIAGO)).toEqual(ordinary);
  });

  it("are not enough for a day on which the clocks change", () => {
    expect(own("2027-03-01")).toEqual([]);
    expect(own("2027-03-22")).toEqual(["2027-03-28"]);
    expect(own("2027-10-25")).toEqual(["2027-10-31"]);
  });

  it("are not enough where midnight is skipped, or 23:00 is there twice", () => {
    expect(own("2027-08-30", SANTIAGO)).toEqual(["2027-09-05"]);
    expect(own("2027-03-29", SANTIAGO)).toEqual(["2027-04-03"]);
  });
});

describe("tasks in the columns", () => {
  it("are once at their own time in a week with a clock change", () => {
    const spring = columnsOf(
      [timed("a", at("2027-03-28 03:30")), timed("b", at("2027-03-27 03:30")), timed("c", at("2027-03-28 12:00"))],
      "2027-03-22",
    );
    // Two and a half hours after midnight, because 02:00 to 03:00 was skipped.
    expect(spring.timed[6]?.map(({ top }) => top)).toEqual([150, 660]);
    expect(spring.timed[5]?.map(({ top }) => top)).toEqual([210]);

    const first = new Date("2027-10-31T00:30:00Z");
    const second = new Date("2027-10-31T01:30:00Z");
    const autumn = columnsOf([timed("a", first), timed("b", second)], "2027-10-25");
    expect(autumn.timed[6]?.map(({ top }) => top)).toEqual([150, 210]);
    expect(autumn.timed.flat()).toHaveLength(2);
  });

  it("are at their time after a midnight that was skipped", () => {
    const { timed: columns } = columnsOf([timed("a", at("2027-09-05 01:15", SANTIAGO))], "2027-08-30", SANTIAGO);
    expect(columns.map((boxes) => boxes.map(({ top }) => top))).toEqual([[], [], [], [], [], [], [15]]);
  });

  it("have a part on each side of midnight", () => {
    const { timed: columns, bars } = columnsOf([timed("a", at("2027-03-06 02:00"), at("2027-03-05 22:00"))], "2027-03-01");
    expect(columns.map((boxes) => boxes.map(({ top, height }) => [top, height]))).toEqual(
      [[], [], [], [], [[1320, 120]], [[0, 120]], []],
    );
    expect(bars).toEqual([]);
  });

  it("are above the hours only on the days that they take from beginning to end", () => {
    const { timed: columns, bars } = columnsOf([timed("a", at("2027-03-06 02:00"), at("2027-03-02 22:00"))], "2027-03-01");
    expect(columns.map((boxes) => boxes.length)).toEqual([0, 1, 0, 0, 0, 1, 0]);
    expect(bars).toMatchObject([{ column: 2, span: 3, startsBefore: true, endsAfter: true }]);
  });

  it("go on over the edges of the week", () => {
    const { bars } = columnsOf([row("a", { startDate: "2027-02-27", dueDate: "2027-03-20" })], "2027-03-01");
    expect(bars).toMatchObject([{ column: 0, span: 7, startsBefore: true, endsAfter: true }]);
  });

  it("have two columns at most, and the second says how many more there are", () => {
    const meeting = (id: string) => timed(id, at("2027-03-05 15:00"), at("2027-03-05 14:00"));
    const two = columnsOf([meeting("a"), meeting("b")], "2027-03-01").timed[4];
    expect(two).toMatchObject([{ kind: "task", columns: 2 }, { kind: "task", columns: 2 }]);
    const three = columnsOf([meeting("a"), meeting("b"), meeting("c")], "2027-03-01").timed[4];
    expect(three).toMatchObject([
      { kind: "task", column: 0, columns: 2 },
      { kind: "more", column: 1, columns: 2, hiddenCount: 2 },
    ]);
  });
});

describe("where the hours open", () => {
  const { hours } = week("2027-03-01");
  const none = hours.map(() => []);

  it("is an hour before now if today is there, and otherwise 08:00", () => {
    const now = at("2027-03-04 12:20");
    expect(firstMinuteOf(hours, none, now)).toBe(11 * 60 + 20);
    expect(openingHour(hours, now)).toEqual({ column: 3, index: 12 });
    const later = at("2027-03-10 12:00");
    expect(firstMinuteOf(hours, none, later)).toBe(8 * 60);
    expect(openingHour(hours, later)).toEqual({ column: 0, index: 8 });
  });

  it("is earlier if any of the days has an earlier task", () => {
    const early = hours.map((_, column) => (column === 5 ? [timed("a", at("2027-03-06 06:30"))] : []));
    expect(firstMinuteOf(hours, early, at("2027-03-10 12:00"))).toBe(6 * 60 + 30);
    expect(firstMinuteOf(hours, early, at("2027-03-04 12:00"))).toBe(11 * 60);
  });
});

it("the hours open at 08:00 of the side where the clocks change", () => {
  const now = at("2027-01-01 12:00");
  for (const from of ["2027-03-22", "2027-10-25"]) {
    const { hours } = week(from);
    const sunday = (time: string) => hours.map((_, column) => (column === 6 ? [timed("a", at(`${addDays(from, 6)} ${time}`))] : []));
    expect(firstMinuteOf(hours, [], now)).toBe(8 * 60);
    expect(firstMinuteOf(hours, sunday("09:30"), now)).toBe(8 * 60);
  }
  const early = week("2027-03-22").hours.map((_, column) => (column === 6 ? [timed("a", at("2027-03-28 06:00"))] : []));
  expect(firstMinuteOf(week("2027-03-22").hours, early, now)).toBe(5 * 60);
});

describe("the keys in the hours", () => {
  const { hours } = week("2027-10-25");
  const spring = week("2027-03-22").hours;
  const go = (key: string, column: number, index: number, days = hours) => hourForKey(key, { column, index }, days);

  it("go by the hour, and stop at the ends of the day", () => {
    expect(go("ArrowDown", 0, 8)).toEqual({ column: 0, index: 9 });
    expect(go("ArrowUp", 0, 0)).toEqual({ column: 0, index: 0 });
    expect(go("Home", 6, 9)).toEqual({ column: 6, index: 0 });
    expect(go("End", 0, 9)).toEqual({ column: 0, index: 23 });
    expect(go("End", 6, 9)).toEqual({ column: 6, index: 24 });
    expect(go("End", 6, 9, spring)).toEqual({ column: 6, index: 22 });
  });

  it("go by the day at the same time, and stay on the first and the last one", () => {
    expect(go("ArrowRight", 0, 14)).toEqual({ column: 1, index: 14 });
    expect(go("ArrowLeft", 1, 14)).toEqual({ column: 0, index: 14 });
    expect(go("ArrowLeft", 0, 14)).toEqual({ column: 0, index: 14 });
    expect(go("ArrowRight", 6, 14)).toEqual({ column: 6, index: 14 });
  });

  it("keep the time on the clock where the clocks change", () => {
    // 14:00 is the 16th hour of a day with 25, and the 14th of one with 23.
    expect(go("ArrowRight", 5, 14)).toEqual({ column: 6, index: 15 });
    expect(go("ArrowLeft", 6, 24)).toEqual({ column: 5, index: 23 });
    expect(go("ArrowRight", 5, 14, spring)).toEqual({ column: 6, index: 13 });
    // 02:00 is there twice: the first. Or not at all: the next one.
    expect(go("ArrowRight", 5, 2)).toEqual({ column: 6, index: 2 });
    expect(go("ArrowLeft", 6, 3)).toEqual({ column: 5, index: 2 });
    expect(go("ArrowRight", 5, 2, spring)).toEqual({ column: 6, index: 2 });
    expect(spring[6]?.hours[2]?.time).toBe("03:00");
  });

  it("leave other keys alone", () => {
    expect(go("Tab", 0, 0)).toBeUndefined();
    expect(go("PageDown", 0, 0)).toBeUndefined();
  });

  it("always lead to an hour that is there", () => {
    const keys = fc.array(fc.constantFrom("ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"), { maxLength: 40 });
    fc.assert(
      fc.property(keys, fc.constantFrom(hours, spring, week("2027-08-30", SANTIAGO).hours), (pressed, days) => {
        let place = openingHour(days, at("2027-01-01 00:00"));
        for (const key of pressed) place = hourForKey(key, place, days) ?? place;
        expect(days[place.column]?.hours[place.index]).toBeDefined();
      }),
    );
  });
});

it("counts the minutes of now in its own day", () => {
  const { hours } = week("2027-10-25");
  const sunday = hours[6];
  expect(sunday && minuteOf(sunday, at("2027-10-31 12:00"))).toBe(13 * 60);
});
