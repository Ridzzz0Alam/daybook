import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Db, getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteTask, deleteTaskForGood, emptyTrash, restoreTask } from "@/modules/trash/service/trash";
import { describeIsolation } from "@/test/tenancy";
import { findTask } from "../db/queries";
import { deleteUndo } from "../db/schedule-queries";
import { tasks } from "../db/schema";
import type { Task } from "../domain/tasks";
import { completeOccurrence, skipOccurrence } from "./repeats";
import { removeDates, setDates, undoDates } from "./schedule";
import { searchTasks } from "./search";
import { getTaggedTaskCount, getTaggedTasks } from "./task-pages";
import { completeTask, reopenTask } from "./tasks";
import { db, deleteUsers, everythingOf, repeatsOf, rowsOf, seedRepeating } from "./test-data";
import * as undoSchedule from "./undo-schedule";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

vi.mock("../db/schedule-queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("../db/schedule-queries")>();
  return { ...original, deleteUndo: vi.fn(original.deleteUndo) };
});

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
  vi.useFakeTimers({ now: new Date("2027-03-01T12:00:00Z"), toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(deleteUsers);

type Seeded = Awaited<ReturnType<typeof seedRepeating>>;
type Seed = Parameters<typeof seedRepeating>[0];

const outOfDate = { ok: false, error: "out_of_date" };
const FIRST = "2027-03-01";
const timed: Seed = {
  clockTime: "09:00",
  timeZone: "Europe/Budapest",
  startDaysBefore: 1,
  startTime: "20:00",
  dates: {
    startAt: new Date("2027-02-28T19:00:00Z"),
    dueAt: new Date("2027-03-01T08:00:00Z"),
    timeZone: "Europe/Budapest",
  },
};
const touched: Seed = { touched: { "2027-03-08": { dueDate: "2027-03-10" }, "2027-03-15": "skipped" } };

const complete = ({ userId, id }: Seeded, changeId: string, occurrenceDate = FIRST) =>
  completeOccurrence(userId, { id, changeId, occurrenceDate });
const skip = ({ userId, id }: Seeded, changeId: string, occurrenceDate = FIRST) =>
  skipOccurrence(userId, { id, changeId, occurrenceDate });
const remove = ({ userId, id }: Seeded, changeId: string) => removeDates(userId, { id, changeId });

const copyOf = async ({ userId, id }: Seeded): Promise<string> => {
  const copy = (await rowsOf(userId)).find((row) => row.repeatOf === id);
  if (!copy) throw new Error("expected a completed copy");
  return copy.id;
};

describe("undoDates for a repeating task", () => {
  it.each<[string, Seed, (seeded: Seeded, changeId: string) => Promise<unknown>]>([
    ["completing", touched, complete],
    ["completing a timed one", timed, complete],
    ["completing the last one", { rule: "FREQ=WEEKLY;COUNT=1" }, complete],
    ["completing one ahead", touched, (seeded, changeId) => complete(seeded, changeId, "2027-03-08")],
    ["skipping", touched, skip],
    ["skipping the last one", { rule: "FREQ=WEEKLY;COUNT=1" }, skip],
    ["skipping one ahead", touched, (seeded, changeId) => skip(seeded, changeId, "2027-03-08")],
    ["removing the due date", { ...timed, ...touched }, remove],
  ])("gives back exactly the same rows after %s", async (_what, seed, change) => {
    const seeded = await seedRepeating(seed);
    const { userId, id } = seeded;
    const before = await everythingOf(userId);
    const changeId = uuidv7();

    expect(await change(seeded, changeId)).toMatchObject({ ok: true });
    expect(await everythingOf(userId)).not.toEqual(before);
    expect(await undoDates(userId, { id, changeId })).toMatchObject({ ok: true });

    expect(await everythingOf(userId)).toEqual(before);
    expect(await undoDates(userId, { id, changeId })).toEqual(outOfDate);
  });

  it("changes nothing when it fails halfway", async () => {
    const seeded = await seedRepeating(touched);
    const changeId = uuidv7();
    await complete(seeded, changeId);
    const before = await everythingOf(seeded.userId);

    vi.mocked(deleteUndo).mockRejectedValueOnce(new Error("halfway"));
    await expect(undoDates(seeded.userId, { id: seeded.id, changeId })).rejects.toThrow("halfway");

    expect(await everythingOf(seeded.userId)).toEqual(before);
  });

  it.each<[string, Seed, (seeded: Seeded) => Promise<unknown>]>([
    ["a later change", {}, (seeded) => complete(seeded, uuidv7(), "2027-03-08")],
    ["reopening the copy", {}, async (seeded) => reopenTask(seeded.userId, { id: await copyOf(seeded) })],
    ["deleting the copy", {}, async (seeded) => deleteTask(seeded.userId, { id: await copyOf(seeded) })],
    [
      "reopening the finished task and completing it again",
      { rule: "FREQ=WEEKLY;COUNT=1" },
      async ({ userId, id }) => {
        await reopenTask(userId, { id });
        await completeTask(userId, { id });
      },
    ],
  ])("is out of date after %s, and changes nothing", async (_what, seed, later) => {
    const seeded = await seedRepeating(seed);
    const changeId = uuidv7();
    await complete(seeded, changeId);
    await later(seeded);
    const before = await everythingOf(seeded.userId);

    expect(await undoDates(seeded.userId, { id: seeded.id, changeId })).toEqual(outOfDate);

    expect(await everythingOf(seeded.userId)).toEqual(before);
  });
});

describe("changing the dates of a repeating task", () => {
  it("is refused by setDates, and removeDates removes the repeat too", async () => {
    const seeded = await seedRepeating(touched);
    const { userId, id } = seeded;
    const before = await everythingOf(userId);

    expect(await setDates(userId, { id, dueDate: "2027-03-02" })).toEqual(outOfDate);
    expect(await everythingOf(userId)).toEqual(before);

    await remove(seeded, uuidv7());
    expect(await everythingOf(userId)).toMatchObject({ repeats: [], occurrences: [] });
    expect((await rowsOf(userId)).find((row) => row.id === id)).toMatchObject({ dueDate: null, occurrenceDate: null });
  });
});

describe("completed copies", () => {
  it("are not on tag pages or in search until they are reopened, and then do not repeat", async () => {
    const seeded = await seedRepeating();
    const { userId, id, b, tagId } = seeded;
    await db.update(tasks).set({ title: "Water plants" }).where(eq(tasks.id, id));
    await db.update(tasks).set({ title: "Water cactus" }).where(eq(tasks.id, b));
    await complete(seeded, uuidv7());
    const copyId = await copyOf(seeded);
    const before = await repeatsOf(userId);
    const found = async () => {
      const [tagged, count, search] = await Promise.all([
        getTaggedTasks(userId, { tagId }),
        getTaggedTaskCount(userId, { tagId }),
        searchTasks(userId, { query: "water" }),
      ]);
      if (!tagged.ok || !count.ok || !search.ok) throw new Error("expected pages");
      expect(count.count).toBe(tagged.tasks.length);
      expect(search.tasks.map((task) => task.id).sort()).toEqual(tagged.tasks.map((task) => task.id).sort());
      return tagged.tasks.map((task) => task.id);
    };
    expect((await found()).sort()).toEqual([id, b].sort());

    expect(await reopenTask(userId, { id: copyId })).toEqual({ ok: true });

    const rows = await rowsOf(userId);
    const copy = rows.find((row) => row.id === copyId);
    expect(copy).toMatchObject({ completedAt: null, dueDate: FIRST, occurrenceDate: null, repeatOf: null });
    expect(await found()).toHaveLength(4);
    expect(await repeatsOf(userId)).toEqual(before);
  });

  it("does not take the repeat from a task that is open already", async () => {
    const seeded = await seedRepeating();
    const before = await everythingOf(seeded.userId);
    expect(await reopenTask(seeded.userId, { id: seeded.id })).toEqual({ ok: true });
    expect(await everythingOf(seeded.userId)).toEqual(before);
  });

  it.each([
    ["by itself", deleteTaskForGood],
    ["with the whole trash", (userId: string) => emptyTrash(userId)],
  ])("stay when their repeating task is deleted for good %s", async (_how, deleteForGood) => {
    const seeded = await seedRepeating(touched);
    const { userId, id } = seeded;
    await complete(seeded, uuidv7());
    const copyId = await copyOf(seeded);

    await deleteTask(userId, { id });
    expect(await deleteForGood(userId, { id })).toEqual({ ok: true });

    const rows = await rowsOf(userId);
    expect(rows.filter((row) => row.id === copyId || row.parentId === copyId)).toMatchObject([
      { repeatOf: null, deletedAt: null },
      { repeatOf: null },
      { repeatOf: null },
    ]);
    expect(await everythingOf(userId)).toMatchObject({ repeats: [], occurrences: [], undos: [] });
  });

  it("does not matter to the trash: a repeating task comes back with its rule and its rows", async () => {
    const seeded = await seedRepeating(touched);
    const before = await everythingOf(seeded.userId);
    await deleteTask(seeded.userId, { id: seeded.id });
    expect(await restoreTask(seeded.userId, { id: seeded.id })).toMatchObject({ ok: true });
    expect(await everythingOf(seeded.userId)).toEqual(before);
  });
});

/** The owner has a repeating task that was completed once, so there is a snapshot. */
function snapshotCase<Fn>(call: (fn: Fn, tx: Db, otherUserId: string, task: Task, changeId: string) => Promise<unknown>) {
  const changeId = uuidv7();
  let task: Task | undefined;
  return {
    seed: async (userId: string) => {
      const seeded = await seedRepeating({ userId });
      await complete(seeded, changeId);
      task = await findTask(db, userId, seeded.id);
      return { markers: [seeded.id, changeId] };
    },
    call: (fn: Fn, otherUserId: string) =>
      db.transaction((tx) => {
        if (!task) throw new Error("expected a task");
        return call(fn, tx, otherUserId, task, changeId);
      }),
    snapshot: everythingOf,
  };
}

const nothing = { repeat: null, ticks: null, copyId: null, isFinished: false };
describeIsolation(undoSchedule, {
  saveSnapshot: snapshotCase((fn, tx, userId, task) => fn(tx, userId, task, uuidv7(), nothing)),
  restoreSnapshot: snapshotCase((fn, tx, userId, task, changeId) => fn(tx, userId, task, changeId)),
});
