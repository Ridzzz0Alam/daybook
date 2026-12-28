import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireSession } from "@/modules/auth/service/session";
import { saveDetectedTimeZone, updateSettings } from "@/modules/settings/service/settings";
import { detectTimeZone, saveSettings } from "./actions";
import { SETTINGS_VALIDATION_MESSAGES } from "./save-settings-result";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/modules/auth/service/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/modules/settings/service/settings", () => ({
  saveDetectedTimeZone: vi.fn(),
  updateSettings: vi.fn(),
}));

function form(timeZone = "Europe/Paris", weekStart = "1"): FormData {
  const data = new FormData();
  data.set("timeZone", timeZone);
  data.set("weekStart", weekStart);
  return data;
}

beforeEach(() => {
  vi.mocked(refresh).mockReset();
  vi.mocked(requireSession).mockReset();
  vi.mocked(requireSession).mockResolvedValue({ userId: "user-1" });
  vi.mocked(updateSettings).mockReset();
  vi.mocked(saveDetectedTimeZone).mockReset();
});

describe("saveSettings", () => {
  it("does not refresh in the frame, where the page of the server would come over it", async () => {
    vi.mocked(updateSettings).mockResolvedValue({ ok: true, settings: { timeZone: "Europe/Paris", weekStart: 1, timeZoneStored: true } });
    expect(await saveSettings(form(), true)).toEqual({ status: "saved" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("saves the form values for the signed-in user, and refreshes the page", async () => {
    vi.mocked(updateSettings).mockResolvedValue({
      ok: true,
      settings: { timeZone: "Europe/Paris", weekStart: 1, timeZoneStored: true },
    });

    expect(await saveSettings(form())).toEqual({ status: "saved" });
    expect(requireSession).toHaveBeenCalledOnce();
    expect(updateSettings).toHaveBeenCalledWith("user-1", {
      timeZone: "Europe/Paris",
      weekStart: "1",
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("maps invalid time zone and week start to the exact messages", async () => {
    vi.mocked(updateSettings).mockResolvedValue({
      ok: false,
      fieldErrors: { timeZone: "invalid", weekStart: "invalid" },
    });

    expect(await saveSettings(form("Not/AZone", "5"))).toEqual({
      status: "invalid",
      fieldErrors: {
        timeZone: SETTINGS_VALIDATION_MESSAGES.timeZone,
        weekStart: SETTINGS_VALIDATION_MESSAGES.weekStart,
      },
    });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("maps a single invalid week start", async () => {
    vi.mocked(updateSettings).mockResolvedValue({
      ok: false,
      fieldErrors: { weekStart: "invalid" },
    });

    expect(await saveSettings(form("Europe/Paris", "2"))).toEqual({
      status: "invalid",
      fieldErrors: { weekStart: SETTINGS_VALIDATION_MESSAGES.weekStart },
    });
  });

  it("lets an unexpected error through, so onRequestError reports it", async () => {
    vi.mocked(updateSettings).mockRejectedValue(new Error("database down"));

    await expect(saveSettings(form())).rejects.toThrow("database down");
  });

  it("checks the session before anything else", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("redirect:/"));

    await expect(saveSettings(form())).rejects.toThrow("redirect:/");
    expect(updateSettings).not.toHaveBeenCalled();
  });
});

describe("detectTimeZone", () => {
  it("saves the zone for the signed-in user, and refreshes the page", async () => {
    vi.mocked(saveDetectedTimeZone).mockResolvedValue({ ok: true });

    await detectTimeZone("Europe/Paris");

    expect(requireSession).toHaveBeenCalledOnce();
    expect(saveDetectedTimeZone).toHaveBeenCalledWith("user-1", "Europe/Paris");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does not refresh the page for a zone that is refused", async () => {
    vi.mocked(saveDetectedTimeZone).mockResolvedValue({ ok: false, error: "invalid_time_zone" });

    await detectTimeZone("Not/AZone");

    expect(refresh).not.toHaveBeenCalled();
  });

  it("checks the session first", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("redirect:/"));

    await expect(detectTimeZone("Europe/Paris")).rejects.toThrow("redirect:/");
    expect(saveDetectedTimeZone).not.toHaveBeenCalled();
  });
});
