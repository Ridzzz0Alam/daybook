import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession } from "@/modules/auth/service/session";
import * as tags from "@/modules/tags/service/tags";
import * as actions from "./actions";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/modules/auth/service/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/modules/tags/service/tags");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(requireSession).mockResolvedValue({ userId: "user-1" });
});

const tag = { id: "id-1", name: "home" };

describe.each([
  ["addTag", () => actions.addTag(tag), tags.createTag, tag, 1],
  ["changeTagName", () => actions.changeTagName(tag), tags.renameTag, tag, 1],
  ["removeTag", () => actions.removeTag({ id: tag.id }), tags.deleteTag, { id: tag.id }, 0],
])("%s", (_name, call, serviceFunction, input, refreshes) => {
  const service = vi.mocked(serviceFunction as (userId: string, input: unknown) => Promise<tags.TagResult>);

  it("saves for the signed-in user", async () => {
    service.mockResolvedValue({ ok: true });

    expect(await call()).toBe("saved");
    expect(service).toHaveBeenCalledExactlyOnceWith("user-1", input);
    expect(refresh).toHaveBeenCalledTimes(refreshes);
  });

  it("says why a change was refused", async () => {
    service.mockResolvedValueOnce({ ok: false, error: "invalid", fields: ["name"] });
    expect(await call()).toBe("invalid");
    expect(refresh).not.toHaveBeenCalled();

    service.mockResolvedValueOnce({ ok: false, error: "not_found" });
    expect(await call()).toBe("not_found");
    expect(refresh).toHaveBeenCalledTimes(refreshes);
  });

  it("does nothing without a session", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("redirect:/"));

    await expect(call()).rejects.toThrow("redirect:/");
    expect(service).not.toHaveBeenCalled();
  });
});

it("refreshes when the name is taken, so that a tag from another tab shows up", async () => {
  vi.mocked(tags.createTag).mockResolvedValue({ ok: false, error: "duplicate" });

  expect(await actions.addTag(tag)).toBe("duplicate");
  expect(refresh).toHaveBeenCalledOnce();
});
