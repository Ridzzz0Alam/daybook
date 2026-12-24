import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import * as schedule from "@/modules/tasks/service/schedule";
import * as taskTags from "@/modules/tasks/service/task-tags";
import * as tasks from "@/modules/tasks/service/tasks";
import * as actions from "./actions";

vi.mock("@/modules/auth/service/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/modules/tasks/service/schedule");
vi.mock("@/modules/tasks/service/tasks");
vi.mock("@/modules/tasks/service/task-tags");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireSession).mockResolvedValue({ userId: "user-1" });
});

const id = "id-1";
const added = { ok: true, task: { id, position: "a1" } };

describe.each([
  ["addTask", actions.addTask, tasks.createTask, { id, listId: "l", title: "A" }, added, "a1"],
  [
    "addTask with a typed date",
    actions.addTask,
    tasks.createTask,
    { id, listId: "l", title: "A", ...NO_DATES, dueDate: "2027-03-05", typed: { changeId: "c", title: "A tomorrow" } },
    added,
    "a1",
  ],
  ["addSubtask", actions.addSubtask, tasks.createSubtask, { id, parentId: "p", title: "A" }, added, "a1"],
  ["changeTask", actions.changeTask, tasks.editTask, { id, title: "A", priority: 2 }, { ok: true }, undefined],
  ["changeTaskDates", actions.changeTaskDates, schedule.setDates, { id, ...NO_DATES, dueDate: "2027-03-05" }, { ok: true }, undefined],
  ["removeTaskDates", actions.removeTaskDates, schedule.removeDates, { id, changeId: "c" }, { ok: true }, undefined],
  ["undoTaskDates", actions.undoTaskDates, schedule.undoDates, { id, changeId: "c" }, { ok: true, dates: NO_DATES }, undefined],
  ["markCompleted", actions.markCompleted, tasks.completeTask, { id }, { ok: true }, undefined],
  ["markOpen", actions.markOpen, tasks.reopenTask, { id }, { ok: true }, undefined],
  ["changeTaskPlace", actions.changeTaskPlace, tasks.moveTask, { id, target: { place: "after", id: "n" } }, { ok: true, position: "a2" }, "a2"],
  ["changeTaskPlace to a column", actions.changeTaskPlace, tasks.moveTask, { id, columnId: "c" }, { ok: true, position: "a1" }, "a1"],
  ["changeTaskList", actions.changeTaskList, tasks.moveTaskToList, { id, listId: "l" }, { ok: true, position: "a2" }, "a2"],
  ["putTagOnTask", actions.putTagOnTask, taskTags.addTagToTask, { id, tagId: "t" }, { ok: true }, undefined],
  ["takeTagOffTask", actions.takeTagOffTask, taskTags.removeTagFromTask, { id, tagId: "t" }, { ok: true }, undefined],
])("%s", (_name, action, serviceFunction, input, answer, position) => {
  const call = () => (action as (input: unknown) => Promise<unknown>)(input);
  const service = vi.mocked(serviceFunction as (userId: string, input: unknown) => Promise<ServiceResult>);

  it("saves for the signed-in user", async () => {
    service.mockResolvedValue(answer as ServiceResult);

    expect(await call()).toEqual({ status: "saved", position });
    expect(service).toHaveBeenCalledExactlyOnceWith("user-1", input);
  });

  it("says why a change was refused", async () => {
    service.mockResolvedValueOnce({ ok: false, error: "invalid", fields: ["title"] });
    expect(await call()).toEqual({ status: "invalid" });

    service.mockResolvedValueOnce({ ok: false, error: "not_found" });
    expect(await call()).toEqual({ status: "not_found" });
  });

  it("does nothing without a session", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("redirect:/"));

    await expect(call()).rejects.toThrow("redirect:/");
    expect(service).not.toHaveBeenCalled();
  });
});

it("says that an “Undo” is out of date", async () => {
  vi.mocked(schedule.undoDates).mockResolvedValueOnce({ ok: false, error: "out_of_date" });
  expect(await actions.undoTaskDates({ id, changeId: "c" })).toEqual({ status: "out_of_date" });
});
