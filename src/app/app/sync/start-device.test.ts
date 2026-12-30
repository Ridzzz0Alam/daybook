import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { ActionGate } from "../actions/action-gate";
import { TaskStore } from "../tasks/store/task-store";
import { startDevice } from "./start-device";

vi.mock("../trash/actions", () => ({}));

it("starts nothing, and leaves the gate as it is, if the user signed out while the copy was being opened", async () => {
  const fetching = vi.spyOn(globalThis, "fetch");
  const gate = new ActionGate();
  let isGone = false;
  const starting = startDevice(uuidv7(), { store: new TaskStore(), gate }, () => "UTC", false, () => isGone);
  isGone = true;
  gate.failForGood("signed_out");
  expect(await starting).toBeNull();
  expect(fetching).not.toHaveBeenCalled();
  await new Promise((next) => setTimeout(next));
  await expect(gate.actions.markCompleted({ id: "a" })).rejects.toThrow("signed_out");
});
