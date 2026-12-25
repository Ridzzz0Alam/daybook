import { beforeEach, describe, expect, it } from "vitest";
import type { SaveResult } from "../actions/save-result";
import { addingSubtask, deleting, openTasks, waitingFor } from "./task-state";
import { TaskStore } from "./task-store";
import { LIST, row, snapshot, titles } from "./test-tasks";

const saved: SaveResult = { status: "saved" };
let store: TaskStore;
const shown = () => titles(openTasks(store.getView(), LIST));
const openCount = () => store.getView().lists.get(LIST)?.openCount;

beforeEach(async () => {
  store = new TaskStore();
  store.receive(snapshot([row("a"), row("b"), row("c")]));
  await store.save(addingSubtask("b", { id: "s", title: "S" }), async () => saved);
});

/** The task as the server answers when it comes out of the trash. */
const restored = (id: string, extra = {}): SaveResult => ({ status: "saved", task: row(id, extra) });

describe("deleting", () => {
  it("takes a task out with its subtasks, and counts one task less", async () => {
    await store.save(deleting("b"), async () => saved);
    expect(shown()).toBe("AC");
    expect(openCount()).toBe(2);
    expect(store.getView().tasks.has("s")).toBe(false);
  });

  it("puts everything back when it was not saved", async () => {
    const outcome = store.save(deleting("b"), async () => {
      throw new Error("offline");
    });
    expect(shown()).toBe("AC");
    expect(await outcome).toBe("failed");
    expect(shown()).toBe("ABC");
    expect(openCount()).toBe(3);
    expect(store.getView().tasks.get("b")?.subtaskCount).toBe(1);
  });

  it("counts a deleted subtask at its task", async () => {
    await store.save(deleting("s"), async () => saved);
    expect(store.getView().tasks.get("b")?.subtaskCount).toBe(0);
    expect(openCount()).toBe(3);
  });

  it("is not undone by a page that the server rendered before", async () => {
    await store.save(deleting("b"), async () => saved);
    store.receive(snapshot([row("a"), row("b"), row("c")]));
    expect(shown()).toBe("AC");
    expect(openCount()).toBe(2);
  });
});

describe("restoring", () => {
  it("shows the task where the server put it, and counts it again", async () => {
    await store.save(deleting("b"), async () => saved);
    await store.save(waitingFor("b"), async () => restored("b", { subtaskCount: 1 }));
    expect(shown()).toBe("ABC");
    expect(openCount()).toBe(3);
    expect(store.getView().tasks.get("b")?.subtaskCount).toBe(1);
  });

  it("does not count a task twice that was never gone", async () => {
    await store.save(waitingFor("b"), async () => restored("b", { subtaskCount: 1 }));
    expect(openCount()).toBe(3);
  });

  it("puts a subtask back at its task, or in the list if it became a task", async () => {
    await store.save(deleting("s"), async () => saved);
    await store.save(waitingFor("s"), async () => restored("s", { parentId: "b" }));
    expect(store.getView().tasks.get("b")?.subtaskCount).toBe(1);
    expect(store.getView().tasks.get("s")?.parentTitle).toBe("B");

    await store.save(deleting("s"), async () => saved);
    await store.save(waitingFor("s"), async () => restored("s", { position: "Zz" }));
    expect(shown()).toBe("SABC");
    expect(openCount()).toBe(4);
  });

  it("changes nothing when it was not saved", async () => {
    await store.save(deleting("b"), async () => saved);
    await store.save(waitingFor("b"), async () => ({ status: "not_found" }));
    expect(shown()).toBe("AC");
  });
});
