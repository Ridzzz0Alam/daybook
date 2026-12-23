import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import * as columns from "@/modules/lists/service/columns";
import * as folders from "@/modules/lists/service/folders";
import * as lists from "@/modules/lists/service/lists";
import * as board from "@/modules/tasks/service/board";
import * as actions from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/modules/auth/service/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/modules/lists/service/lists");
vi.mock("@/modules/lists/service/folders");
vi.mock("@/modules/lists/service/columns");
vi.mock("@/modules/tasks/service/board");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireSession).mockResolvedValue({ userId: "user-1" });
});

const id = "id-1";
const target = { place: "end" } as const;

describe.each([
  ["addList", () => actions.addList({ id, name: "A", folderId: null }), lists.createList, { id, name: "A", folderId: null }],
  ["changeListName", () => actions.changeListName({ id, name: "A" }), lists.renameList, { id, name: "A" }],
  [
    "changeListPlace",
    () => actions.changeListPlace({ id, folderId: null, target }),
    lists.moveList,
    { id, folderId: null, target },
  ],
  ["changeListView", () => actions.changeListView({ id, view: "board" }), lists.setListView, { id, view: "board" }],
  ["addColumn", () => actions.addColumn({ id, listId: "l", name: "A" }), columns.createColumn, { id, listId: "l", name: "A" }],
  ["changeColumnName", () => actions.changeColumnName({ id, name: "A" }), columns.renameColumn, { id, name: "A" }],
  ["changeColumnPlace", () => actions.changeColumnPlace({ id, target }), columns.moveColumn, { id, target }],
  ["removeColumn", () => actions.removeColumn({ id }), board.deleteColumn, { id }],
  ["addFolder", () => actions.addFolder({ id, name: "A" }), folders.createFolder, { id, name: "A" }],
  ["changeFolderName", () => actions.changeFolderName({ id, name: "A" }), folders.renameFolder, { id, name: "A" }],
  ["changeFolderPlace", () => actions.changeFolderPlace({ id, target }), folders.moveFolder, { id, target }],
  ["removeFolder", () => actions.removeFolder({ id }), folders.deleteFolder, { id }],
])("%s", (_name, call, serviceFunction, input) => {
  const service = vi.mocked(serviceFunction as (userId: string, input: unknown) => Promise<ServiceResult>);

  it("saves for the signed-in user and refreshes the page", async () => {
    service.mockResolvedValue({ ok: true });

    expect(await call()).toBe("saved");
    expect(service).toHaveBeenCalledExactlyOnceWith("user-1", input);
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does nothing without a session", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("redirect:/"));

    await expect(call()).rejects.toThrow("redirect:/");
    expect(service).not.toHaveBeenCalled();
  });
});

describe("a change that is refused", () => {
  it("keeps the page as it is when the input is invalid", async () => {
    vi.mocked(lists.createList).mockResolvedValue({ ok: false, error: "invalid", fields: ["name"] });

    expect(await actions.addList({ id, name: "", folderId: null })).toBe("invalid");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes when the item is gone, so that the sidebar stops showing it", async () => {
    vi.mocked(lists.renameList).mockResolvedValue({ ok: false, error: "not_found" });

    expect(await actions.changeListName({ id, name: "A" })).toBe("not_found");
    expect(refresh).toHaveBeenCalledOnce();
  });
});
