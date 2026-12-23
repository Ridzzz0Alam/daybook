import { beforeEach, describe, expect, it, vi } from "vitest";
import { receiveOpenPage } from "./receive";
import type { SaveResult } from "./save-result";
import { addingTask, completing, editing, moving, openTasks } from "./task-state";
import { TaskStore } from "./task-store";
import { LIST, row, snapshot, titles } from "./test-tasks";

const saved: SaveResult = { status: "saved" };

function deferred<Value>() {
  let resolve!: (value: Value) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<Value>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

let store: TaskStore;
const shown = () => titles(openTasks(store.getView(), LIST));

beforeEach(() => {
  store = new TaskStore();
  store.receive(snapshot([row("a"), row("b"), row("c")]));
});

describe("save", () => {
  it("shows a change before the server answers, and keeps it once saved", async () => {
    const answer = deferred<SaveResult>();
    const listener = vi.fn();
    store.subscribe(listener);

    const outcome = store.save(addingTask(LIST, { id: "x", title: "X" }), () => answer.promise);
    expect(shown()).toBe("XABC");
    expect(listener).toHaveBeenCalledOnce();

    answer.resolve({ status: "saved", position: "Zz" });
    expect(await outcome).toBe("saved");
    expect(shown()).toBe("XABC");
    expect(store.getView().tasks.get("x")?.position).toBe("Zz");
  });

  it("puts a task back when its move fails, and keeps a move made after it", async () => {
    const failing = deferred<SaveResult>();
    const outcomes = [
      store.save(moving("a", { place: "after", id: "c" }), () => failing.promise),
      store.save(moving("c", { place: "before", id: "b" }), async () => ({ status: "saved", position: "aaV" })),
    ];
    expect(shown()).toBe("CBA");

    failing.reject(new Error("offline"));
    expect(await Promise.all(outcomes)).toEqual(["failed", "saved"]);
    expect(shown()).toBe("ACB");
  });

  it("sends one change at a time, in order, and goes on after one that failed", async () => {
    const [first, second] = [deferred<SaveResult>(), deferred<SaveResult>()];
    const sendSecond = vi.fn(() => second.promise);
    const sendThird = vi.fn(async () => saved);
    const outcomes = [
      store.save(addingTask(LIST, { id: "x", title: "X" }), () => first.promise),
      store.save(completing("a", new Date()), sendSecond),
      store.save(completing("b", new Date()), sendThird),
    ];
    await new Promise((resolve) => setTimeout(resolve));
    expect(sendSecond).not.toHaveBeenCalled();

    first.resolve(saved);
    await outcomes[0];
    await vi.waitFor(() => expect(sendSecond).toHaveBeenCalledOnce());
    expect(sendThird).not.toHaveBeenCalled();

    second.reject(new Error("offline"));
    expect(await Promise.all(outcomes)).toEqual(["saved", "failed", "saved"]);
    expect(sendThird).toHaveBeenCalledOnce();
  });

  it("undoes only the change that failed, while later ones wait to be saved", async () => {
    const [first, second, third] = [deferred<SaveResult>(), deferred<SaveResult>(), deferred<SaveResult>()];
    const adding = store.save(addingTask(LIST, { id: "x", title: "X" }), () => first.promise);
    const completingA = store.save(completing("a", new Date()), () => second.promise);
    const renaming = store.save(editing("a", { title: "New" }), () => third.promise);
    expect(shown()).toBe("XBC");

    first.resolve({ status: "not_found" });
    expect(await adding).toBe("not_found");
    expect(shown()).toBe("BC");

    second.reject(new Error("offline"));
    expect(await completingA).toBe("failed");
    expect(shown()).toBe("NewBC");
    expect(store.getView().lists.get(LIST)).toMatchObject({ openCount: 3, completedCount: 0 });

    third.resolve(saved);
    expect(await renaming).toBe("saved");
    expect(shown()).toBe("NewBC");
  });
});

describe("read", () => {
  const page = { tasks: [row("a"), row("b"), row("c"), row("d")], next: null };

  it("waits until nothing is being saved", async () => {
    const answer = deferred<SaveResult>();
    const fetchPage = vi.fn(async () => page);
    void store.save(completing("a", new Date()), () => answer.promise);
    const reading = store.read(fetchPage, (state, data) => receiveOpenPage(state, LIST, undefined, data));

    await Promise.resolve();
    expect(fetchPage).not.toHaveBeenCalled();
    answer.resolve(saved);
    await reading;
    expect(fetchPage).toHaveBeenCalledOnce();
  });

  it("reads again when something changed meanwhile, so that an old answer cannot undo it", async () => {
    const old = deferred<typeof page>();
    const fetchPage = vi.fn(async () => ({ ...page, tasks: page.tasks.slice(1) }));
    fetchPage.mockImplementationOnce(() => old.promise);
    const reading = store.read(fetchPage, (state, data) => receiveOpenPage(state, LIST, undefined, data));

    await store.save(completing("a", new Date()), async () => saved);
    old.resolve(page);
    await reading;

    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(shown()).toBe("BCD");
  });

  it("gives the read what the server confirmed, after the changes it waited for", async () => {
    const answer = deferred<SaveResult>();
    void store.save(moving("a", { place: "after", id: "c" }), () => answer.promise);
    const positions: (string | undefined)[] = [];
    const reading = store.read(
      async (state) => positions.push(state.tasks.get("a")?.position),
      (state) => state,
    );
    answer.resolve({ status: "saved", position: "az" });
    await reading;
    expect(positions).toEqual(["az"]);
  });

  it("passes on an error, and changes nothing", async () => {
    const failing = store.read(() => Promise.reject(new Error("offline")), (state) => state);
    await expect(failing).rejects.toThrow("offline");
    expect(shown()).toBe("ABC");
  });
});

describe("snapshots that come with a page", () => {
  it("shows a snapshot before the store has it, and the same after", () => {
    const next = snapshot([row("b")]);
    expect(titles(openTasks(store.withSnapshot(store.getView(), next), LIST))).toBe("B");

    store.receive(next);
    expect(shown()).toBe("B");
    expect(store.withSnapshot(store.getView(), next)).toBe(store.getView());
  });

  it("ignores an old snapshot that comes back with the browser's Back button", () => {
    const old = snapshot([row("a")]);
    store.receive(old);
    store.receive(snapshot([row("a"), row("b")]));
    store.receive(old);

    expect(shown()).toBe("AB");
  });

  it("does not undo a change from a moment ago, and does take the server's word later", async () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    try {
      await store.save(addingTask(LIST, { id: "x", title: "X" }), async () => ({ status: "saved", position: "Zz" }));
      store.receive(snapshot([row("a"), row("b"), row("c")]));
      expect(shown()).toBe("XABC");
      expect(store.getView().lists.get(LIST)?.openCount).toBe(4);

      vi.advanceTimersByTime(11_000);
      store.receive(snapshot([row("a")]));
      expect(shown()).toBe("A");
    } finally {
      vi.useRealTimers();
    }
  });
});

it("keeps failures until they are dismissed", () => {
  store.fail({ scope: "list", message: "One" });
  store.fail({ scope: "list", message: "Two" });
  const [first] = store.getView().failures;
  store.dismiss(first?.key ?? 0);

  expect(store.getView().failures.map((failure) => failure.message)).toEqual(["Two"]);
});
