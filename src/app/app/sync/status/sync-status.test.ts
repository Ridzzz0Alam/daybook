import { describe, expect, it } from "vitest";
import type { DeviceView } from "../device";
import type { Change, Problem, Waiting } from "../device-db";
import { reasonText, statusOf, summaryOf, titleOf, typedIn } from "./sync-status";

const change = (fields: Record<string, unknown> = {}): Change => ({ id: "1", hlc: "", entity: "task", entityId: "t", fields, basedOn: null });
const waiting = (count: number, answered = false): Waiting[] => Array.from({ length: count }, () => ({ change: change(), answered }));
const problem = (part: Partial<Problem> = {}): Problem => ({ change: change(), code: "gone", at: 0, ...part });
const view = (part: Partial<DeviceView> = {}): DeviceView => ({
  ...{ rows: new Map(), shown: new Map(), waiting: [], problems: [], isComplete: true, syncedAt: 1, status: "done" },
  ...part,
});
const online = { isOnline: true, isSlow: false };
const offline = { isOnline: false, isSlow: false };

describe("the status", () => {
  it("says nothing when all is well, and nothing about a change that was made just now", () => {
    expect(statusOf(view(), online)).toBeNull();
    expect(statusOf(view({ waiting: waiting(3) }), online)).toBeNull();
    expect(statusOf(view({ status: "unreachable" }), online)).toBeNull();
  });

  it.each([
    [view({ problems: [problem()], status: "signed_out" }), offline, "1 problem", "1 problem"],
    [view({ problems: [problem(), problem()] }), online, "2 problems", "2 problems"],
    [view({ status: "signed_out" }), offline, "Sign in to save", "Sign in"],
    [view({ status: "update_needed", waiting: waiting(1) }), offline, "Update needed", "Update needed"],
    [view({ status: "closed" }), online, "Update needed", "Update needed"],
    [view(), offline, "Offline", "Offline"],
    [view({ waiting: waiting(3) }), offline, "Offline · 3 waiting", "3 waiting"],
    [view({ waiting: waiting(3) }), { isOnline: true, isSlow: true }, "Saving 3…", "Saving 3…"],
  ])("shows the first that is true (%#)", (state, now, long, short) => {
    expect(statusOf(state, now)).toMatchObject({ long, short });
  });

  it("does not count what the server has already", () => {
    expect(statusOf(view({ waiting: [...waiting(2, true), ...waiting(1)] }), offline)).toMatchObject({
      long: "Offline · 1 waiting",
      label: "Sync status: offline, 1 change waiting",
    });
  });
});

describe("the panel", () => {
  it.each([
    [view({ status: "signed_out" }), true, ["You were signed out. Sign in to go on."], "sign_in"],
    [view({ status: "signed_out", waiting: waiting(1) }), true, ["You were signed out. Sign in as the same user to save 1 change."], "sign_in"],
    [view(), false, ["You are offline."], null],
    [view({ waiting: waiting(1) }), false, ["You are offline.", "1 change is kept on this device and will be saved when you are back."], null],
    [view({ isComplete: false }), false, ["You are offline.", "Not all tasks are on this device yet."], null],
    [view({ status: "unreachable", waiting: waiting(2) }), true, ["Daybook cannot be reached. It tries again by itself."], "try_now"],
    [view({ waiting: waiting(2) }), true, ["Saving 2 changes…"], "try_now"],
    [view(), true, ["All changes are saved."], "try_now"],
    [view({ problems: [problem()] }), true, ["All other changes are saved."], "try_now"],
  ])("says what is the case (%#)", (state, isOnline, lines, action) => {
    expect(summaryOf(state, isOnline)).toEqual({ lines, action });
  });
});

describe("a problem", () => {
  it("says why, what it is about, and what was typed", () => {
    expect(reasonText(problem())).toBe("it was deleted for good on another device.");
    expect(reasonText(problem({ code: "invalid" }))).toBe("Daybook could not accept this change.");
    expect(titleOf(problem({ about: "Buy milk" }))).toBe("Buy milk");
    // From before the name was kept.
    expect(titleOf(problem())).toBe("A task");
    expect(typedIn(change({ title: "Milk", notes: "2 litres", priority: 1 }))).toBe("Milk\n\n2 litres");
    expect(typedIn(change({ priority: 1 }))).toBe("");
    expect(typedIn({ id: "1", hlc: "", action: "completeOccurrence", input: { id: "t" } })).toBe("");
  });
});
