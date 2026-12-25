import { afterEach, expect, it, vi } from "vitest";
import { fetchTask } from "./api";
import { row } from "./test-tasks";

afterEach(() => vi.unstubAllGlobals());

it("gives instants back as dates, and leaves an all-day date the text it is", async () => {
  const instant = new Date("2027-03-05T16:00:00Z");
  const timed = row("a", { dueAt: instant, startAt: instant, completedAt: instant, timeZone: "Europe/Budapest" });
  const allDay = row("b", { dueDate: "2027-03-05", startDate: "2027-03-01" });
  const answer = { task: timed, subtasks: [allDay] };
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify(answer)));

  expect(await fetchTask("a", new AbortController().signal)).toEqual(answer);
});
