import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import { receiveOpenPage } from "./receive";
import type { SaveResult } from "../actions/save-result";
import { completing } from "./repeat-state";
import { addingTask, editing, moving, openTasks } from "./task-state";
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

describe("whenSaved", () => {
  it("waits for every change, also one that fails, and not at all without one", async () => {
    await store.whenSaved();
    const [first, second] = [deferred<SaveResult>(), deferred<SaveResult>()];
    void store.save(addingTask(LIST, { id: "x", title: "X" }), () => first.promise);
    void store.save(editing("a", { title: "A2" }), () => second.promise);
    let isSaved = false;
    const waiting = store.whenSaved().then(() => (isSaved = true));

    first.resolve(saved);
    await new Promise((next) => setTimeout(next));
    expect(isSaved).toBe(false);
    second.reject(new Error("offline"));
    await waiting;
    expect(isSaved).toBe(true);
  });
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

  it("shows new dates at once, and the ones from before when they cannot be saved", async () => {
    const answers = [deferred<SaveResult>(), deferred<SaveResult>()] as const;
    const dueOf = () => store.getView().tasks.get("a")?.dueDate;
    const due = (dueDate: string) => ({ ...NO_DATES, dueDate });
    const first = store.save(editing("a", due("2027-03-05")), () => answers[0].promise);
    const second = store.save(editing("a", due("2027-03-09")), () => answers[1].promise);
    expect(dueOf()).toBe("2027-03-09");

    answers[0].resolve(saved);
    await first;
    answers[1].resolve({ status: "out_of_date" });
    expect(await second).toBe("out_of_date");
    expect(dueOf()).toBe("2027-03-05");
  });

  it("removes dates, and brings them back with an undo that is sent after the removal", async () => {
    const dates = { ...NO_DATES, dueDate: "2027-03-05", startDate: "2027-03-01" };
    const removal = deferred<SaveResult>();
    const sent: string[] = [];
    await store.save(editing("a", dates), async () => saved);
    const removing = store.save(editing("a", NO_DATES), () => {
      sent.push("remove");
      return removal.promise;
    });
    expect(store.getView().tasks.get("a")).toMatchObject(NO_DATES);
    const undoing = store.save(editing("a", dates), async () => {
      sent.push("undo");
      return saved;
    });
    expect(store.getView().tasks.get("a")).toMatchObject(dates);

    removal.resolve(saved);
    expect(await Promise.all([removing, undoing])).toEqual(["saved", "saved"]);
    expect(sent).toEqual(["remove", "undo"]);
    expect(store.getView().tasks.get("a")).toMatchObject(dates);
  });

  describe("a new task with a typed date", () => {
    const due = { ...NO_DATES, dueDate: "2027-03-05" };
    const typed = { title: "X friday", ...NO_DATES };
    const shownTask = () => store.getView().tasks.get("x");

    it("shows its date at once, and the typed title without a date when that is kept as text", async () => {
      const answers = [deferred<SaveResult>(), deferred<SaveResult>()] as const;
      const adding = store.save(addingTask(LIST, { id: "x", title: "X", ...due }), () => answers[0].promise);
      expect(shownTask()).toMatchObject({ title: "X", ...due });

      const keeping = store.save(editing("x", typed), () => answers[1].promise);
      expect(shownTask()).toMatchObject(typed);
      answers[0].resolve(saved);
      await adding;
      expect(shownTask()).toMatchObject(typed);
      answers[1].resolve(saved);
      await keeping;
      expect(shownTask()).toMatchObject(typed);
    });

    it("goes back to the title and the date together when keeping it as text is refused", async () => {
      await store.save(addingTask(LIST, { id: "x", title: "X", ...due }), async () => saved);
      expect(await store.save(editing("x", typed), async () => ({ status: "out_of_date" }))).toBe("out_of_date");
      expect(shownTask()).toMatchObject({ title: "X", ...due });
    });

    it("does not come back when it could not be added", async () => {
      const adding = store.save(addingTask(LIST, { id: "x", title: "X", ...due }), () => Promise.reject(new Error("offline")));
      const keeping = store.save(editing("x", typed), async () => ({ status: "not_found" }));
      expect(await Promise.all([adding, keeping])).toEqual(["failed", "not_found"]);
      expect(shownTask()).toBeUndefined();
      expect(shown()).toBe("ABC");
    });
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
