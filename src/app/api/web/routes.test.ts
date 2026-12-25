import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSession } from "@/modules/auth/service/session";
import { getCalendarTasks, getOverdueTasks } from "@/modules/tasks/service/calendar";
import { getCompletedTasks, getOpenTasks, getTaggedTasks, getTask } from "@/modules/tasks/service/task-pages";
import { searchTasks } from "@/modules/tasks/service/search";
import { getTrash } from "@/modules/trash/service/trash-page";
import { GET as getCalendar } from "./calendar/route";
import { GET as getListTasks } from "./lists/[listId]/tasks/route";
import { GET as getSearchPage } from "./search/route";
import { GET as getTagTasks } from "./tags/[tagId]/tasks/route";
import { GET as getTrashPage } from "./trash/route";
import { GET as getTaskDetail } from "./tasks/[taskId]/route";

vi.mock("@/modules/auth/service/session", () => ({ getSession: vi.fn() }));
vi.mock("@/modules/tasks/service/calendar");
vi.mock("@/modules/tasks/service/task-pages");
vi.mock("@/modules/tasks/service/search");
vi.mock("@/modules/trash/service/trash-page");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getSession).mockResolvedValue({ userId: "user-1" });
});

const listTasks = (query = "") =>
  getListTasks(new Request(`http://localhost/api/web/lists/l/tasks${query}`), {
    params: Promise.resolve({ listId: "l" }),
  });
const tagTasks = (query = "") =>
  getTagTasks(new Request(`http://localhost/api/web/tags/t/tasks${query}`), { params: Promise.resolve({ tagId: "t" }) });
const taskDetail = () =>
  getTaskDetail(new Request("http://localhost/api/web/tasks/t"), { params: Promise.resolve({ taskId: "t" }) });
const trash = (query = "") => getTrashPage(new Request(`http://localhost/api/web/trash${query}`));
const search = (query = "?q=milk") => getSearchPage(new Request(`http://localhost/api/web/search${query}`));

const calendar = (query = "?from=2027-03-01&to=2027-03-30") =>
  getCalendar(new Request(`http://localhost/api/web/calendar${query}`));
const overdue = () => calendar("?state=overdue");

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

  it.each([["none", null], ["c", "c"]])("passes on the board column %s", async (column, columnId) => {
    vi.mocked(getOpenTasks).mockResolvedValue(page);
    await listTasks(`?column=${column}`);
    expect(vi.mocked(getOpenTasks).mock.calls[0]?.[1]).toMatchObject({ listId: "l", columnId });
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

describe("GET /api/web/tags/[tagId]/tasks", () => {
  it("gives the first page, or the one after a task", async () => {
    vi.mocked(getTaggedTasks).mockResolvedValue(page);

    expect(await (await tagTasks()).json()).toEqual(page);
    await tagTasks("?id=a");

    expect(vi.mocked(getTaggedTasks).mock.calls).toEqual([
      ["user-1", { tagId: "t", after: undefined }],
      ["user-1", { tagId: "t", after: { id: "a" } }],
    ]);
  });
});

describe("GET /api/web/trash", () => {
  it("gives the first page, or the one after an item", async () => {
    vi.mocked(getTrash).mockResolvedValue({ ok: true, items: [], next: null });

    expect(await (await trash()).json()).toEqual({ ok: true, items: [], next: null });
    await trash("?deletedAt=2026-01-01T00:00:00.000Z&id=t");

    expect(vi.mocked(getTrash).mock.calls).toEqual([
      ["user-1", { after: undefined }],
      ["user-1", { after: { deletedAt: "2026-01-01T00:00:00.000Z", id: "t" } }],
    ]);
  });
});

describe("GET /api/web/search", () => {
  it("gives the first page, or the one after a task", async () => {
    vi.mocked(searchTasks).mockResolvedValue({ ok: true, tasks: [], next: null });

    expect(await (await search("?q=oat+milk%26")).json()).toEqual({ ok: true, tasks: [], next: null });
    await search("?q=milk&match=notes&id=t");
    await search("");

    expect(vi.mocked(searchTasks).mock.calls).toEqual([
      ["user-1", { query: "oat milk&", after: undefined }],
      ["user-1", { query: "milk", after: { match: "notes", id: "t" } }],
      ["user-1", { query: "", after: undefined }],
    ]);
  });
});

describe("GET /api/web/calendar", () => {
  it("gives the tasks of a range of days", async () => {
    const answer = { ok: true as const, tasks: [], repeating: [], repeats: {}, timeZone: "UTC" };
    vi.mocked(getCalendarTasks).mockResolvedValue(answer);

    expect(await (await calendar()).json()).toEqual(answer);
    await calendar("");

    expect(vi.mocked(getCalendarTasks).mock.calls).toEqual([
      ["user-1", { from: "2027-03-01", to: "2027-03-30" }],
      ["user-1", { from: null, to: null }],
    ]);
  });

  it("gives what is overdue at a moment", async () => {
    const answer = { ok: true as const, tasks: [], timeZone: "UTC" };
    vi.mocked(getOverdueTasks).mockResolvedValue(answer);

    expect(await (await calendar("?state=overdue&now=2027-03-04T11:00:00.000Z")).json()).toEqual(answer);

    expect(getOverdueTasks).toHaveBeenCalledExactlyOnceWith("user-1", { now: "2027-03-04T11:00:00.000Z" });
    expect(getCalendarTasks).not.toHaveBeenCalled();
  });
});

describe.each([
  ["a page of a list", listTasks, getOpenTasks],
  ["a page of a tag", tagTasks, getTaggedTasks],
  ["a task", taskDetail, getTask],
  ["a page of the trash", trash, getTrash],
  ["a page of a search", search, searchTasks],
  ["a range of days", calendar, getCalendarTasks],
  ["what is overdue", overdue, getOverdueTasks],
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
