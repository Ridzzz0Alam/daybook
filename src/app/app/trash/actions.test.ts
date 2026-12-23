import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import * as trash from "@/modules/trash/service/trash";
import * as actions from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/modules/auth/service/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/modules/trash/service/trash");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireSession).mockResolvedValue({ userId: "user-1" });
});

const input = { id: "id-1" };

describe.each([
  ["deleteTask", 0],
  ["deleteList", 0],
  ["restoreTask", 0],
  ["restoreList", 1],
  ["deleteTaskForGood", 0],
  ["deleteListForGood", 0],
] as const)("%s", (name, refreshes) => {
  const action = actions[name];
  const service = vi.mocked(trash[name] as (userId: string, input: unknown) => Promise<ServiceResult>);

  it("saves for the signed-in user", async () => {
    service.mockResolvedValue({ ok: true });
    expect(await action(input)).toEqual({ status: "saved" });
    expect(service).toHaveBeenCalledExactlyOnceWith("user-1", input);
    expect(refresh).toHaveBeenCalledTimes(refreshes);
  });

  it("says why a change was refused", async () => {
    service.mockResolvedValueOnce({ ok: false, error: "invalid", fields: ["id"] });
    expect(await action(input)).toEqual({ status: "invalid" });
    service.mockResolvedValueOnce({ ok: false, error: "not_found" });
    expect(await action(input)).toEqual({ status: "not_found" });
  });

  it("does nothing without a session", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("redirect:/"));
    await expect(action(input)).rejects.toThrow("redirect:/");
    expect(service).not.toHaveBeenCalled();
  });
});

describe("emptyTrash", () => {
  it("empties the trash of the signed-in user, and nothing without a session", async () => {
    vi.mocked(trash.emptyTrash).mockResolvedValue({ ok: true });
    expect(await actions.emptyTrash()).toEqual({ status: "saved" });
    expect(trash.emptyTrash).toHaveBeenCalledExactlyOnceWith("user-1");

    vi.mocked(requireSession).mockRejectedValue(new Error("redirect:/"));
    await expect(actions.emptyTrash()).rejects.toThrow("redirect:/");
    expect(trash.emptyTrash).toHaveBeenCalledOnce();
  });
});
