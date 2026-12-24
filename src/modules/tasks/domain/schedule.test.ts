import { expect, it } from "vitest";
import { describeInMachineZones } from "@/test/machine-zones";
import { datesSchema, hasDates, NO_DATES, type TaskDates, wrongDateFields } from "./schedule";

const dates = (change: Partial<TaskDates>): TaskDates => ({ ...NO_DATES, ...change });
const at = (text: string) => new Date(text);
const BUDAPEST = "Europe/Budapest";
const timed = { dueAt: at("2027-03-05T16:00:00Z"), timeZone: BUDAPEST };

describeInMachineZones("dates of a task", () => {
  it.each<[string, Partial<TaskDates>]>([
    ["no dates", {}],
    ["an all-day date", { dueDate: "2027-03-05" }],
    ["29 February in a leap year", { dueDate: "2028-02-29" }],
    ["the first and the last day", { startDate: "1970-01-01", dueDate: "2099-12-31" }],
    ["an all-day start on the due date", { startDate: "2027-03-05", dueDate: "2027-03-05" }],
    ["a timed date", timed],
    ["a timed start at the due time", { ...timed, startAt: timed.dueAt }],
    ["a timed start on an earlier day", { ...timed, startAt: at("2027-03-01T07:30:00Z") }],
    // The year counts on the clocks of the zone, not in UTC.
    ["the first minute of 1970 in Auckland", { dueAt: at("1969-12-31T12:00:00Z"), timeZone: "Pacific/Auckland" }],
    ["the last minute of 2099 in Los Angeles", { dueAt: at("2100-01-01T07:59:00Z"), timeZone: "America/Los_Angeles" }],
  ])("accepts %s", (_what, change) => {
    expect(wrongDateFields(dates(change))).toEqual([]);
  });

  it.each<[string, Partial<TaskDates>, (keyof TaskDates)[]]>([
    ["30 February", { dueDate: "2027-02-30" }, ["dueDate"]],
    ["29 February in another year", { dueDate: "2027-02-29" }, ["dueDate"]],
    ["1969", { dueDate: "1969-12-31" }, ["dueDate"]],
    ["2100", { dueDate: "2100-01-01" }, ["dueDate"]],
    ["another way to write a date", { dueDate: "5 March 2027" }, ["dueDate"]],
    ["an empty date", { dueDate: "" }, ["dueDate"]],
    ["an impossible start", { startDate: "2027-02-30", dueDate: "2027-03-05" }, ["startDate"]],
    ["an all-day start after the due date", { startDate: "2027-03-06", dueDate: "2027-03-05" }, ["startDate"]],
    ["a timed start after the due time", { ...timed, startAt: at("2027-03-05T16:01:00Z") }, ["startAt"]],
    ["a start without a due date", { startDate: "2027-03-05" }, ["startDate"]],
    ["a timed start with an all-day due date", { startAt: timed.dueAt, dueDate: "2027-03-05" }, ["startAt"]],
    ["an all-day start with a timed due date", { ...timed, startDate: "2027-03-05" }, ["startDate"]],
    ["both kinds of due date", { ...timed, dueDate: "2027-03-05" }, ["dueAt"]],
    ["a timed date without a zone", { dueAt: timed.dueAt }, ["timeZone"]],
    ["a zone that does not exist", { dueAt: timed.dueAt, timeZone: "Europe/Atlantis" }, ["timeZone"]],
    ["an offset as the zone", { dueAt: timed.dueAt, timeZone: "+01:00" }, ["timeZone"]],
    ["a zone with an all-day date", { dueDate: "2027-03-05", timeZone: BUDAPEST }, ["timeZone"]],
    ["a zone without a date", { timeZone: BUDAPEST }, ["timeZone"]],
    ["seconds", { ...timed, dueAt: at("2027-03-05T16:00:01Z") }, ["dueAt"]],
    ["the last minute of 1969", { dueAt: at("1969-12-31T10:59:00Z"), timeZone: "Pacific/Auckland" }, ["dueAt"]],
    ["the first minute of 2100", { dueAt: at("2100-01-01T08:00:00Z"), timeZone: "America/Los_Angeles" }, ["dueAt"]],
    ["the last moment a Date can hold", { ...timed, dueAt: new Date(8.64e15) }, ["dueAt"]],
    ["an invalid Date", { ...timed, dueAt: new Date(NaN) }, ["dueAt"]],
  ])("refuses %s", (_what, change, fields) => {
    expect(wrongDateFields(dates(change))).toEqual(fields);
  });

  it("reads its own JSON, as the snapshot for an undo needs", () => {
    for (const change of [{}, { startDate: "2027-03-01", dueDate: "2027-03-05" }, { ...timed, startAt: timed.dueAt }]) {
      expect(datesSchema.parse(JSON.parse(JSON.stringify(dates(change))))).toEqual(dates(change));
    }
    expect(datesSchema.parse({ dueDate: "2027-03-05" })).toEqual(dates({ dueDate: "2027-03-05" }));
  });

  it("refuses what is not a date at all", () => {
    for (const wrong of [{ dueDate: 5 }, { dueAt: "soon" }, { dueAt: 0 }, { ...timed, dueAt: "2027-03-05T16:00" }]) {
      expect(datesSchema.safeParse(wrong).success).toBe(false);
    }
  });

  it("knows whether there is a due date", () => {
    expect([{}, { dueDate: "2027-03-05" }, timed].map((change) => hasDates(dates(change)))).toEqual([false, true, true]);
  });
});
