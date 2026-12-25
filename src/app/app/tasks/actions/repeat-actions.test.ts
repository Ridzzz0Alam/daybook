import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OutOfDate, ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import * as changes from "@/modules/tasks/service/change-repeats";
import * as repeats from "@/modules/tasks/service/repeats";
import * as actions from "./repeat-actions";
import { row } from "../store/test-tasks";

vi.mock("@/modules/auth/service/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/modules/tasks/service/change-repeats");
vi.mock("@/modules/tasks/service/repeats");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireSession).mockResolvedValue({ userId: "user-1" });
});

const id = "id-1";
const occurrence = { id, occurrenceDate: "2027-03-04", changeId: "c" };
const rule = "FREQ=DAILY";
const later = { id, occurrenceDate: "2027-03-11", ...NO_DATES, dueDate: "2027-03-11", rule, newTaskId: "n" };
const [task, made] = [row("a"), row("b")];

describe.each([
  ["completes an occurrence", actions.completeTaskOccurrence, repeats.completeOccurrence, occurrence, { task, copy: made }, { task, made }],
  ["completes one that is over", actions.completeTaskOccurrence, repeats.completeOccurrence, occurrence, { task, copy: null }, { task, made: null }],
  ["skips an occurrence", actions.skipTaskOccurrence, repeats.skipOccurrence, occurrence, { task }, { task }],
  ["starts a repeat", actions.startTaskRepeat, repeats.startRepeat, { id, rule }, { task }, { task }],
  ["changes a repeat", actions.changeTaskRepeat, changes.changeLaterOccurrences, later, { task, newTask: made }, { task, made }],
  ["stops a repeat", actions.stopTaskRepeat, repeats.removeRepeat, { id }, {}, {}],
])("%s", (_name, action, serviceFunction, input, answer, shown) => {
  const call = () => (action as (input: unknown) => Promise<unknown>)(input);
  const service = vi.mocked(serviceFunction as (userId: string, input: unknown) => Promise<ServiceResult | OutOfDate>);

  it("for the signed-in user", async () => {
    service.mockResolvedValue({ ok: true, ...answer });
    expect(await call()).toEqual({ status: "saved", ...shown });
    expect(service).toHaveBeenCalledExactlyOnceWith("user-1", input);
  });

  it.each(["not_found", "out_of_date"] as const)("or says that it is %s", async (error) => {
    service.mockResolvedValue({ ok: false, error });
    expect(await call()).toEqual({ status: error });
  });

  it("or does nothing without a session", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("redirect:/"));
    await expect(call()).rejects.toThrow("redirect:/");
    expect(service).not.toHaveBeenCalled();
  });
});
