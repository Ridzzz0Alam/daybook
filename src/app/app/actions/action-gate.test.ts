import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TaskStore } from "../tasks/store/task-store";
import { waitingFor } from "../tasks/store/task-state";
import { ActionGate, LONGEST_HOLD_MS } from "./action-gate";
import type { Actions } from "./actions";

const SAVED = { status: "saved" } as const;
let gate: ActionGate;
let done: string[];
let target: Actions;

beforeEach(() => {
  vi.useFakeTimers();
  gate = new ActionGate();
  done = [];
  const act = (name: string) => async ({ id }: { id: string }) => {
    done.push(`${name} ${id}`);
    return SAVED;
  };
  target = { markCompleted: act("complete"), deleteTask: act("delete") } as unknown as Actions;
});
afterEach(() => void vi.useRealTimers());

it("holds changes until the copy is there, and sends them in their order", async () => {
  const changes = [gate.actions.markCompleted({ id: "a" }), gate.actions.deleteTask({ id: "b" })];
  expect(gate.getView().heldSince).not.toBeNull();
  expect(gate.isIdle).toBe(false);
  expect(done).toEqual([]);
  gate.open(target);
  expect(await Promise.all(changes)).toEqual([SAVED, SAVED]);
  expect(done).toEqual(["complete a", "delete b"]);
  expect(gate.isIdle).toBe(true);
  expect(gate.getView().heldSince).toBeNull();
});

it("refuses every change of the task store's queue, not only the first", async () => {
  const store = new TaskStore();
  const outcomes = Promise.all(["a", "b", "c"].map((id) => store.save(waitingFor(id), () => gate.actions.markCompleted({ id }))));
  await vi.advanceTimersByTimeAsync(1);
  const retry = vi.fn();
  gate.retryWith(retry);
  gate.fail("unreachable");
  expect(await outcomes).toEqual(["failed", "failed", "failed"]);
  expect(retry).not.toHaveBeenCalled();
  expect(gate.getView()).toMatchObject({ problem: "unreachable", hasRefused: true, heldSince: null });
});

it("tries again to get a copy when the user makes a change after that, once for all", async () => {
  const retry = vi.fn();
  gate.retryWith(retry);
  gate.fail("storage");
  await vi.advanceTimersByTimeAsync(1);
  const changes = [gate.actions.markCompleted({ id: "a" }), gate.actions.deleteTask({ id: "b" })];
  expect(retry).toHaveBeenCalledOnce();
  expect(gate.getView()).toMatchObject({ problem: "storage", isTrying: true });
  gate.open(target);
  expect(await Promise.all(changes)).toEqual([SAVED, SAVED]);
  expect(gate.getView()).toMatchObject({ problem: null, isTrying: false });
});

it("gives an answer even if nothing ever happens", async () => {
  const refused = expect(gate.actions.markCompleted({ id: "a" })).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(LONGEST_HOLD_MS);
  await refused;
  expect(gate.isHolding).toBe(false);
  expect(gate.getView().problem).toBe("unreachable");
});

it("a failure after the copy is there changes nothing", async () => {
  gate.open(target);
  gate.fail("storage");
  expect(gate.getView().problem).toBeNull();
  expect(await gate.actions.markCompleted({ id: "a" })).toEqual(SAVED);
});

it("refuses at once, and has no way to try again, when a copy can no longer come", async () => {
  gate.failForGood("signed_out");
  vi.advanceTimersByTime(0);
  expect(gate.tryAgain()).toBe(false);
  vi.advanceTimersByTime(0);
  await expect(gate.actions.markCompleted({ id: "a" })).rejects.toThrow("signed_out");
  expect(gate.isHolding).toBe(false);
  expect(gate.getView()).toMatchObject({ problem: "signed_out", isTrying: false });
});
