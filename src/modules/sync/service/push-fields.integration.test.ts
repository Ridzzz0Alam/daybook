import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteTaskForGood } from "@/modules/trash/service/trash";
import { getDb } from "@/lib/db/client";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import { writeHlc } from "@/modules/sync/domain/hlc";
import { copyOf, deviceOf, due, fieldsOf, place, START } from "@/test/sync-device";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mocked(getDb).mockReturnValue(db);

afterAll(deleteUsers);

let userId: string;
let a: ReturnType<typeof deviceOf>;
let b: ReturnType<typeof deviceOf>;
let listId: string;
let taskId: string;

/** Two devices of a user who has a list with one task, both made at minute 0. */
beforeEach(async () => {
  userId = await newUser();
  a = deviceOf(userId, "a");
  b = deviceOf(userId, "b");
  [listId, taskId] = [uuidv7(), uuidv7()];
  const list = a.set(0, "list", listId, { name: "Home", folderId: null, position: "a0" });
  expect(await a.push(list, a.set(0, "task", taskId, { title: "Milk", ...place(listId) }))).toEqual(["done", "done"]);
});

const task = (id = taskId) => fieldsOf(userId, "task", id);
const list = (id = listId) => fieldsOf(userId, "list", id);
const inboxOf = async () => [...(await copyOf(userId))].find(([, row]) => row.fields.isInbox)?.[0].split(" ")[1];

describe("the later change wins, whatever the order of arrival", () => {
  it("for each group of fields", async () => {
    await b.push(b.set(5, "task", taskId, { title: "Oat milk", ...due("2027-03-05") }));
    await a.push(a.set(3, "task", taskId, { title: "Soy milk", priority: 2, ...due("2027-03-09") }));
    expect(await task()).toMatchObject({ title: "Oat milk", priority: 2, dueDate: "2027-03-05" });
    await a.push(a.set(6, "task", taskId, { title: "Rice milk" }));
    expect(await task()).toMatchObject({ title: "Rice milk", dueDate: "2027-03-05" });
  });

  it("for completing and reopening, with the time when the user did it", async () => {
    await b.push(b.set(5, "task", taskId, { completed: true }));
    await a.push(a.set(3, "task", taskId, { completed: false }));
    expect(await task()).toMatchObject({ completed: true, completedAt: new Date(START + 5 * 60_000) });
    await a.push(a.set(6, "task", taskId, { completed: false }));
    expect(await task()).toMatchObject({ completed: false, completedAt: null });
  });

  it("never puts the time of completing into the future", async () => {
    const change = { ...a.set(0, "task", taskId, { completed: true }), hlc: writeHlc({ millis: Date.now() + 120_000, counter: 0, deviceId: "a" }) };
    expect(await a.push(change)).toEqual(["done"]);
    const { completedAt } = (await task()) ?? {};
    expect((completedAt as Date).getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("completes open subtasks too, except one that was reopened later", async () => {
    const [first, second] = [uuidv7(), uuidv7()];
    await a.push(
      a.set(1, "task", first, { title: "1", ...place(listId, "a0", taskId) }),
      a.set(1, "task", second, { title: "2", ...place(listId, "a1", taskId) }),
      a.set(7, "task", second, { completed: false }),
    );
    await b.push(b.set(5, "task", taskId, { completed: true }));
    expect(await task(first)).toMatchObject({ completed: true });
    expect(await task(second)).toMatchObject({ completed: false });
    await a.push(a.set(3, "task", first, { completed: false }));
    expect(await task(first)).toMatchObject({ completed: true });
  });

  it("for names, folders, views and columns", async () => {
    const [folderId, columnId] = [uuidv7(), uuidv7()];
    await a.push(
      a.set(1, "folder", folderId, { name: "Private", position: "a0" }),
      a.set(1, "column", columnId, { name: "Now", listId, position: "a0" }),
      a.set(4, "list", listId, { folderId, position: "a1" }),
      a.set(4, "task", taskId, place(listId, "a2", null, columnId)),
    );
    const older = [
      b.set(3, "list", listId, { folderId: null, position: "a5" }),
      b.set(3, "list", listId, { view: "board" }),
      b.set(3, "task", taskId, place(listId, "a7")),
      b.set(3, "column", columnId, { name: "Next" }),
    ];
    expect(await b.push(...older)).toEqual(["done", "done", "done", "done"]);
    expect(await list()).toMatchObject({ folderId, position: "a1", view: "board" });
    expect(await task()).toMatchObject({ columnId, position: "a2" });
    expect(await fieldsOf(userId, "column", columnId)).toMatchObject({ name: "Next", listId });
  });
});

describe("a change counts once", () => {
  it("gives the first answer again and does nothing", async () => {
    const changes = [a.set(1, "task", taskId, { title: "Tea" }), a.set(1, "task", uuidv7(), { title: "No place" })];
    const first = await a.send(...changes);
    await b.push(b.set(2, "task", taskId, { title: "Coffee" }));
    expect(await a.send(...changes)).toEqual(first);
    expect(await task()).toMatchObject({ title: "Coffee" });
  });

  it("does it once when the same request arrives several times at the same time", async () => {
    const id = uuidv7();
    const change = a.set(1, "task", id, { title: "Once", ...place(listId, "a1") });
    const answers = await Promise.all([a.push(change), a.push(change), a.push(change)]);
    expect(answers).toEqual([["done"], ["done"], ["done"]]);
    expect([...(await copyOf(userId)).values()].filter((row) => row.fields.title === "Once")).toHaveLength(1);
  });

  it("does not let a rejected change stop the next one, or leave a part of it", async () => {
    const wrong = a.set(1, "task", taskId, { title: "Changed", ...due("2027-02-30") });
    const noFit = a.set(1, "task", taskId, { title: "Changed", ...due("2027-03-02", "FREQ=WEEKLY;BYDAY=MO") });
    expect(await a.push(wrong, noFit, a.set(1, "task", taskId, { priority: 1 }))).toEqual(["invalid", "invalid", "done"]);
    expect(await task()).toMatchObject({ title: "Milk", priority: 1, dueDate: null });
  });
});

describe("clocks that are ahead", () => {
  it("count as the next one after everything the server knows", async () => {
    await b.push(b.set(5, "task", taskId, { title: "Oat milk" }));
    await a.push(a.set(60 * 24 * 365, "task", taskId, { title: "From next year" }));
    expect(await task()).toMatchObject({ title: "From next year" });
    const clock = (await copyOf(userId)).get(`task ${taskId}`)?.clocks.title ?? "";
    expect(clock > b.clock(5) && Number(clock.slice(0, 13)) <= Date.now()).toBe(true);
  });

  it("must be of the device that sends them", async () => {
    expect(await a.push(b.set(1, "task", taskId, { title: "Tea" }), { ...a.set(1, "task", taskId, { title: "Tea" }), hlc: "1" })).toEqual([
      "invalid",
      "invalid",
    ]);
  });
});

describe("notes", () => {
  const versions = async () => [...(await copyOf(userId))].filter(([key]) => key.startsWith("noteVersion")).map(([, row]) => row.fields);

  it("keeps the text that loses, when nobody has seen both", async () => {
    await a.push(a.set(1, "task", taskId, { notes: "first" }));
    await b.push(b.set(3, "task", taskId, { notes: "from b" }, a.clock(1)));
    expect(await versions()).toEqual([]);
    await a.push(a.set(2, "task", taskId, { notes: "from a" }, a.clock(1)));
    expect(await task()).toMatchObject({ notes: "from b" });
    expect(await versions()).toMatchObject([{ taskId, text: "from a", hlc: a.clock(2), dismissed: false }]);
    await a.push(a.set(4, "task", taskId, { notes: "later from a" }, a.clock(1)));
    expect((await versions()).map((version) => version.text).sort()).toEqual(["from a", "from b"]);
  });

  it("lets the user dismiss a version, and bring it back", async () => {
    await a.push(a.set(1, "task", taskId, { notes: "from a" }));
    await b.push(b.set(2, "task", taskId, { notes: "from b" }));
    const [key = ""] = [...(await copyOf(userId)).keys()].filter((each) => each.startsWith("noteVersion"));
    const id = key.split(" ")[1] ?? "";
    expect(await a.push(a.set(3, "noteVersion", id, { dismissed: true }))).toEqual(["done"]);
    expect(await versions()).toMatchObject([{ dismissed: true }]);
    await b.push(b.set(4, "noteVersion", id, { dismissed: false }));
    expect(await versions()).toMatchObject([{ dismissed: false }]);
    expect(await a.push(a.set(3, "noteVersion", uuidv7(), { dismissed: true }))).toEqual(["not_found"]);
  });
});

describe("the trash", () => {
  it("keeps something there when it is changed, and shows the change after restoring", async () => {
    await a.push(a.set(1, "task", taskId, { trashed: true }));
    await b.push(b.set(2, "task", taskId, { title: "Oat milk", completed: true, ...due("2027-03-05") }));
    expect(await task()).toMatchObject({ trashed: true, trashedWith: taskId, title: "Oat milk" });
    await b.push(b.set(3, "task", taskId, { trashed: false }));
    expect(await task()).toMatchObject({ trashed: false, title: "Oat milk", completed: true, dueDate: "2027-03-05" });
    await a.push(a.set(2, "task", taskId, { trashed: true }));
    expect(await task()).toMatchObject({ trashed: false });
  });

  it("completes and reopens something there with its subtasks", async () => {
    const sub = uuidv7();
    await a.push(
      a.set(1, "task", sub, { title: "Sub", ...place(listId, "a0", taskId) }),
      a.set(2, "task", taskId, { trashed: true }),
      a.set(3, "task", taskId, { completed: true }),
    );
    expect(await Promise.all([task(), task(sub)])).toMatchObject([{ completed: true }, { completed: true }]);
    await b.push(b.set(4, "task", taskId, { completed: false }), b.set(5, "task", taskId, { trashed: false }));
    expect(await Promise.all([task(), task(sub)])).toMatchObject([
      { completed: false, completedAt: null, trashed: false },
      { completed: true, trashed: false },
    ]);
  });

  it("keeps something there that the user put there too, when what it went with comes back", async () => {
    const sub = uuidv7();
    await a.push(
      a.set(1, "task", sub, { title: "Sub", ...place(listId, "a0", taskId) }),
      a.set(2, "list", listId, { trashed: true }),
    );
    // The other device knew nothing of the list.
    await b.push(b.set(5, "task", taskId, { trashed: true }));
    await a.push(a.set(4, "list", listId, { trashed: false }));
    expect(await Promise.all([list(), task(), task(sub)])).toMatchObject([
      { trashed: false },
      { trashed: true, trashedWith: taskId },
      { trashed: true, trashedWith: taskId },
    ]);
    // Older than what took it along.
    await a.push(a.set(4, "task", sub, { trashed: false }));
    expect(await task(sub)).toMatchObject({ trashed: true, trashedWith: taskId });
  });

  it("does not let a task go from one list in the trash to another one there", async () => {
    const other = uuidv7();
    await a.push(
      a.set(1, "list", other, { name: "Other", folderId: null, position: "a1" }),
      a.set(2, "list", listId, { trashed: true }),
      a.set(2, "list", other, { trashed: true }),
    );
    await b.push(b.set(3, "task", taskId, place(other)), b.set(4, "list", listId, { trashed: false }));
    expect(await task()).toMatchObject({ listId: await inboxOf(), trashed: false });
  });

  it("takes the tasks of a list along, and brings back only those", async () => {
    const [before, sub] = [uuidv7(), uuidv7()];
    await a.push(
      a.set(1, "task", before, { title: "Before", ...place(listId, "a1") }),
      a.set(1, "task", sub, { title: "Sub", ...place(listId, "a0", taskId) }),
      a.set(2, "task", before, { trashed: true }),
      a.set(3, "list", listId, { trashed: true }),
    );
    expect(await list()).toMatchObject({ trashed: true, trashedWith: listId });
    expect(await Promise.all([task(), task(sub), task(before)])).toMatchObject([
      { trashedWith: listId },
      { trashedWith: listId },
      { trashedWith: before },
    ]);
    await b.push(b.set(4, "list", listId, { trashed: false }));
    expect(await Promise.all([list(), task(), task(sub), task(before)])).toMatchObject([
      { trashed: false },
      { trashed: false },
      { trashed: false },
      { trashed: true },
    ]);
  });

  it("puts a task into the Inbox if its list went to the trash or was deleted meanwhile", async () => {
    const [added, moved, other] = [uuidv7(), uuidv7(), uuidv7()];
    await a.push(
      a.set(1, "list", other, { name: "Other", folderId: null, position: "a1" }),
      a.set(1, "task", moved, { title: "Moved", ...place(other) }),
      a.set(2, "list", listId, { trashed: true }),
    );
    const late = [b.set(1, "task", added, { title: "Added", ...place(listId) }), b.set(3, "task", moved, place(listId))];
    expect(await b.push(...late)).toEqual(["done", "done"]);
    const inbox = await inboxOf();
    expect(await Promise.all([task(added), task(moved)])).toMatchObject([
      { listId: inbox, trashed: false },
      { listId: inbox, trashed: false },
    ]);
  });

  it("brings back a task that was in the trash only with its list, if it was moved to another one", async () => {
    const [other, sub] = [uuidv7(), uuidv7()];
    await a.push(
      a.set(1, "list", other, { name: "Other", folderId: null, position: "a1" }),
      a.set(1, "task", sub, { title: "Sub", ...place(listId, "a0", taskId) }),
      a.set(3, "list", listId, { trashed: true }),
    );
    await b.push(b.set(2, "task", taskId, place(other)));
    expect(await task()).toMatchObject({ listId: other, trashed: false });
    expect(await task(sub)).toMatchObject({ listId: other, trashed: false });
  });

  it("makes a restored subtask an ordinary task if its task stays there", async () => {
    const sub = uuidv7();
    await a.push(a.set(1, "task", sub, { title: "Sub", ...place(listId, "a0", taskId) }), a.set(2, "task", taskId, { trashed: true }));
    await b.push(b.set(3, "task", sub, { trashed: false }));
    expect(await task(sub)).toMatchObject({ trashed: false, parentId: null, listId });
    expect(await task()).toMatchObject({ trashed: true });
  });

  it("puts a new subtask of a task in the trash there too", async () => {
    const sub = uuidv7();
    await a.push(a.set(2, "task", taskId, { trashed: true }));
    await b.push(b.set(1, "task", sub, { title: "Sub", ...place(listId, "a0", taskId) }));
    expect(await task(sub)).toMatchObject({ trashed: true, trashedWith: taskId });
  });
});

describe("what is gone", () => {
  it("refuses changes to something that was deleted for good, or never there", async () => {
    await a.push(a.set(1, "task", taskId, { trashed: true }));
    expect(await deleteTaskForGood(userId, { id: taskId })).toEqual({ ok: true });
    const late = [
      b.set(2, "task", taskId, { title: "Late" }),
      b.set(2, "task", taskId, { title: "Again", ...place(listId) }),
      b.set(2, "task", uuidv7(), { title: "Sub", ...place(listId, "a0", taskId) }),
      b.set(2, "task", uuidv7(), { title: "Never" }),
      b.set(2, "task", uuidv7(), { title: "Sub", ...place(listId, "a0", uuidv7()) }),
      b.set(2, "column", uuidv7(), { name: "Now", listId: uuidv7(), position: "a0" }),
    ];
    expect(await b.push(...late)).toEqual(["gone", "gone", "gone", "not_found", "not_found", "not_found"]);
    expect(await task()).toBeUndefined();
  });

  it("deletes a folder, a column and a tag, and keeps what was in them", async () => {
    const [folderId, columnId, tagId] = [uuidv7(), uuidv7(), uuidv7()];
    await a.push(
      a.set(1, "folder", folderId, { name: "Private", position: "a0" }),
      a.set(1, "column", columnId, { name: "Now", listId, position: "a0" }),
      a.set(1, "tag", tagId, { name: "home" }),
      a.set(1, "list", listId, { folderId, position: "a0" }),
      a.set(1, "task", taskId, { ...place(listId, "a0", null, columnId), tags: { [tagId]: true } }),
    );
    expect(await task()).toMatchObject({ columnId, tags: { [tagId]: true } });
    const deletions = (device: typeof a) => [
      device.act(2, "deleteFolder", { id: folderId }),
      device.act(2, "deleteColumn", { id: columnId }),
      device.act(2, "deleteTag", { id: tagId }),
    ];
    expect(await a.push(...deletions(a))).toEqual(["done", "done", "done"]);
    expect(await b.push(...deletions(b))).toEqual(["done", "done", "done"]);
    expect(await list()).toMatchObject({ folderId: null });
    expect(await task()).toMatchObject({ columnId: null, tags: {} });
    const late = b.set(3, "task", taskId, { ...place(listId, "a3", null, columnId), tags: { [tagId]: true } });
    expect(await b.push(late, b.set(3, "list", listId, { folderId, position: "a4" }))).toEqual(["done", "done"]);
    expect(await task()).toMatchObject({ columnId: null, position: "a3", tags: {} });
    expect(await list()).toMatchObject({ folderId: null, position: "a4" });
    expect(await b.push(b.act(2, "deleteTag", { id: uuidv7() }), b.act(2, "dropEverything", {}))).toEqual(["not_found", "invalid"]);
    expect(await b.push(b.act(2, "toString", {}), b.act(2, "__proto__", {}))).toEqual(["invalid", "invalid"]);
  });

  it("keeps a move out of a folder that was made before the folder was deleted, and arrives later", async () => {
    const [first, second] = [uuidv7(), uuidv7()];
    await a.push(
      a.set(1, "folder", first, { name: "First", position: "a0" }),
      a.set(1, "folder", second, { name: "Second", position: "a1" }),
      a.set(1, "list", listId, { folderId: first, position: "a0" }),
      a.act(5, "deleteFolder", { id: first }),
    );
    expect(await b.push(b.set(4, "list", listId, { folderId: second, position: "a2" }))).toEqual(["done"]);
    expect(await list()).toMatchObject({ folderId: second, position: "a2" });
  });
});

describe("tags", () => {
  it("makes two new tags with the same name one, and understands the id of the other", async () => {
    const [first, second] = [uuidv7(), uuidv7()];
    await a.push(a.set(1, "tag", first, { name: "Home" }));
    const results = await b.send(
      b.set(2, "tag", second, { name: "home" }),
      b.set(2, "task", taskId, { tags: { [second]: true } }),
      b.set(3, "tag", second, { name: "House" }),
    );
    expect(results).toMatchObject([{ status: "merged", mergedInto: first }, { status: "done" }, { status: "done" }]);
    expect(await task()).toMatchObject({ tags: { [first]: true } });
    expect(await fieldsOf(userId, "tag", first)).toEqual({ name: "House" });
    expect(await fieldsOf(userId, "tag", second)).toBeUndefined();
    expect(await b.push(b.act(4, "deleteTag", { id: second }))).toEqual(["done"]);
    expect(await task()).toMatchObject({ tags: {} });
  });

  it("refuses a name that another tag has", async () => {
    const [first, second] = [uuidv7(), uuidv7()];
    await a.push(a.set(1, "tag", first, { name: "home" }), a.set(1, "tag", second, { name: "work" }));
    expect(await a.push(a.set(2, "tag", second, { name: "HOME" }), a.set(3, "tag", first, { name: "HOME" }))).toEqual(["taken", "done"]);
  });
});

describe("rules of the fields", () => {
  it("leaves the Inbox its name, place and life, and lets it be a board", async () => {
    const inbox = (await inboxOf()) ?? "";
    const wrong = [{ name: "Mine" }, { folderId: null, position: "a5" }, { trashed: true }];
    expect(await a.push(...wrong.map((fields) => a.set(1, "list", inbox, fields)))).toEqual(["invalid", "invalid", "invalid"]);
    expect(await a.push(a.set(1, "list", inbox, { view: "board" }))).toEqual(["done"]);
    expect(await list(inbox)).toMatchObject({ view: "board", isInbox: true });
  });

  it("keeps a subtask with its task, without dates and without subtasks", async () => {
    const [sub, other] = [uuidv7(), uuidv7()];
    await a.push(
      a.set(1, "task", sub, { title: "Sub", ...place(listId, "a0", taskId) }),
      a.set(1, "list", other, { name: "Other", folderId: null, position: "a1" }),
    );
    expect(await a.push(a.set(2, "task", sub, due("2027-03-05")))).toEqual(["invalid"]);
    expect(await a.push(a.set(2, "task", uuidv7(), { title: "Deeper", ...place(listId, "a0", sub) }))).toEqual(["invalid"]);
    await a.push(a.set(3, "task", sub, place(other, "a4", null)), a.set(4, "task", taskId, place(other, "a0")));
    expect(await task(sub)).toMatchObject({ parentId: taskId, listId: other, position: "a4" });
  });

  it.each([
    ["a wrong priority", { priority: 9 }],
    ["an empty title", { title: " " }],
    ["a position that is no key", place(uuidv7(), "0")],
    ["an unknown field", { color: "red" }],
    ["a part of a group", { dueDate: "2027-03-05" }],
    ["a tag without a proper id", { tags: { x: true } }],
    ["a NUL character", { notes: "a\0b" }],
  ])("refuses %s", async (_name, fields) => {
    expect(await a.push(a.set(1, "task", taskId, fields))).toEqual(["invalid"]);
  });
});
