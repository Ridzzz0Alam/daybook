import { describe, expect, it } from "vitest";
import { ruleFrom } from "@/modules/tasks/domain/change-repeats";
import { allDay, BUDAPEST, on, over, ruleOf, stored, timed } from "@/modules/tasks/domain/repeat-test-data";
import { previewOf } from "./preview";

const daysOf = (preview: ReturnType<typeof previewOf>) => preview?.dates.map(({ dueDate }) => dueDate);

describe("the preview of a new rule", () => {
  it("has the first three dates", () => {
    const preview = previewOf(ruleOf("FREQ=WEEKLY;BYDAY=TH"), allDay(on(4)), null, BUDAPEST);
    expect(daysOf(preview)).toEqual([on(4), on(11), on(18)]);
    expect(preview?.isMoved).toBe(false);
  });

  it("has fewer when the rule ends, and none when nothing fits", () => {
    expect(daysOf(previewOf(ruleOf("FREQ=DAILY;COUNT=2"), allDay(on(4)), null, BUDAPEST))).toEqual([on(4), on(5)]);
    expect(previewOf(ruleOf("FREQ=DAILY;UNTIL=20270303"), allDay(on(4)), null, BUDAPEST)).toBeNull();
  });

  it("says when the due date moves", () => {
    const preview = previewOf(ruleOf("FREQ=WEEKLY;BYDAY=MO"), allDay(on(4)), null, BUDAPEST);
    expect(preview).toMatchObject({ isMoved: true, repeat: { startsOn: on(8) } });
    expect(daysOf(preview)).toEqual([on(8), on(15), on(22)]);
  });

  it("keeps the time on the clock when the clocks change", () => {
    const preview = previewOf(ruleOf("FREQ=WEEKLY;BYDAY=TH"), timed("2027-03-18T16:00:00Z"), null, BUDAPEST);
    expect(preview?.dates.map(({ dueAt }) => dueAt?.toISOString().slice(0, 13))).toEqual(["2027-03-18T16", "2027-03-25T16", "2027-04-01T15"]);
  });
});

describe("the preview of a changed rule", () => {
  const weekly = stored("FREQ=WEEKLY;BYDAY=MO;COUNT=5", { touched: [over(on(15))] });
  const from = (day: number) => ({ stored: weekly, occurrence: { originalDate: on(day), dates: allDay(on(day)) } });

  it("starts with the occurrence that is open, and leaves out those that are over", () => {
    expect(daysOf(previewOf(ruleOf("FREQ=WEEKLY;BYDAY=MO"), allDay(on(1)), from(1), BUDAPEST))).toEqual([on(1), on(8), on(22)]);
    expect(daysOf(previewOf(ruleOf("FREQ=DAILY"), allDay(on(8)), from(8), BUDAPEST))).toEqual([on(8), on(9), on(10)]);
  });

  it("counts the times that are left", () => {
    expect(ruleFrom(weekly, from(1).occurrence, BUDAPEST).end).toEqual({ kind: "count", count: 5 });
    expect(ruleFrom(weekly, from(8).occurrence, BUDAPEST).end).toEqual({ kind: "count", count: 4 });
  });
});
