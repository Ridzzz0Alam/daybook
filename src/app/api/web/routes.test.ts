import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSession } from "@/modules/auth/service/session";
import { getCompletedTasks, getOpenTasks, getTask } from "@/modules/tasks/service/task-pages";
import { GET as getListTasks } from "./lists/[listId]/tasks/route";
import { GET as getTaskDetail } from "./tasks/[taskId]/route";

vi.mock("@/modules/auth/service/session", () => ({ getSession: vi.fn() }));
vi.mock("@/modules/tasks/service/task-pages");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSession).mockResolvedValue({ userId: "user-1" });
});

const listTasks = (query = "") =>
  getListTasks(new Request(`http://localhost/api/web/lists/l/tasks${query}`), {
    params: Promise.resolve({ listId: "l" }),
  });
const taskDetail = () =>
  getTaskDetail(new Request("http://localhost/api/web/tasks/t"), { params: Promise.resolve({ taskId: "t" }) });

const page = { ok: true as const, tasks: [], next: null };

describe("GET /api/web/lists/[listId]/tasks", () => {
  it("gives the first page of open tasks, and lets nothing cache it", async () => {
    vi.mocked(getOpenTasks).mockResolvedValue(page);

    const response = await listTasks();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual(page);
    expect(getOpenTasks).toHaveBeenCalledExactlyOnceWith("user-1", { listId: "l", after: undefined });
  });

  it("passes on where the page starts", async () => {
    vi.mocked(getOpenTasks).mockResolvedValue(page);
    vi.mocked(getCompletedTasks).mockResolvedValue(page);

    await listTasks("?position=a0&id=t");
    await listTasks("?state=completed&completedAt=2026-01-01T00:00:00.000Z&id=t");

    expect(vi.mocked(getOpenTasks).mock.calls[0]?.[1]).toMatchObject({ after: { position: "a0", id: "t" } });
    expect(vi.mocked(getCompletedTasks).mock.calls[0]?.[1]).toMatchObject({
      after: { completedAt: "2026-01-01T00:00:00.000Z", id: "t" },
    });
  });
});

describe.each([
  ["a page of a list", listTasks, getOpenTasks],
  ["a task", taskDetail, getTask],
])("%s", (_name, get, service) => {
  it("answers 401 without a session, and reads nothing", async () => {
    vi.mocked(getSession).mockResolvedValue(null);

    expect((await get()).status).toBe(401);
    expect(service).not.toHaveBeenCalled();
  });

  it("answers 404 for something that is not there, and 400 for a wrong value", async () => {
    vi.mocked(service).mockResolvedValueOnce({ ok: false, error: "not_found" });
    expect((await get()).status).toBe(404);

    vi.mocked(service).mockResolvedValueOnce({ ok: false, error: "invalid", fields: ["id"] });
    expect((await get()).status).toBe(400);
  });
});
