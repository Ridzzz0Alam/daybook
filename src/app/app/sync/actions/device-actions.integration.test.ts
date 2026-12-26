import "fake-indexeddb/auto";
import { afterAll, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { requireSession } from "@/modules/auth/service/session";
import { getListOverview } from "@/modules/lists/service/lists";
import { pullChanges } from "@/modules/sync/service/pull";
import { pushChanges } from "@/modules/sync/service/push";
import { getTags } from "@/modules/tags/service/tags";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import type { ListedTask } from "@/modules/tasks/domain/tasks";
import { searchTasks } from "@/modules/tasks/service/search";
import { getCompletedTasks, getOpenTaskCounts, getOpenTasks, getTaggedTasks } from "@/modules/tasks/service/task-pages";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import type { TrashItem } from "@/modules/trash/domain/trash";
import { getTrash } from "@/modules/trash/service/trash-page";
import { type Actions, serverActions } from "../../actions/action-switch";
import { searchCopy } from "../../search/search-copy";
import { completedTasks, openTasks, taggedTasks } from "../../tasks/store/task-state";
import { Device } from "../device";
import { screensFrom } from "../screen/from-copy";
import type { SyncServer } from "../server";
import { deviceActions } from "./device-actions";

/*
 * The same changes twice: by one user with the server actions, and by another with those on the device. Both must answer the same, and show
 * the same afterwards, before and after the device has synced.
 */

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mock("@/modules/auth/service/session", () => ({ requireSession: vi.fn() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mocked(getDb).mockReturnValue(db);
vi.stubGlobal("reportError", (error: unknown) => {
  throw error;
});

const open: Device[] = [];
afterAll(async () => {
  open.forEach((device) => device.close());
  await deleteUsers();
});

const ZONE = "UTC";
const QUERIES = ["mil", "milk bread", "cafe", "rye"];

/** The server without the network between, which can be taken away. */
const connection = { isUp: true };
const serverOf = (userId: string): SyncServer => ({
  async push(batch) {
    if (!connection.isUp) return { ok: false, error: "unreachable" };
    const answer = await pushChanges(userId, { userId, ...batch });
    return answer.ok ? { ...answer, serverTime: Date.now() } : { ok: false, error: "refused" };
  },
  async pull(since) {
    if (!connection.isUp) return { ok: false, error: "unreachable" };
    const answer = await pullChanges(userId, { since, forUser: userId });
    return answer.ok ? { ...answer, serverTime: Date.now() } : { ok: false, error: "refused" };
  },
});

type Ids = (name: string) => string;
type User = { userId: string; actions: Actions; ids: Ids; names: Map<string, string>; device?: Device };

function idsOf() {
  const byName = new Map<string, string>();
  const names = new Map<string, string>();
  const ids: Ids = (name) => {
    const id = byName.get(name) ?? uuidv7();
    byName.set(name, id);
    names.set(id, name);
    return id;
  };
  return { ids, names };
}

const shape = (task: ListedTask, nameOf: (id: string | null) => string | null) => {
  const { title, priority, position, dueDate, occurrenceDate, subtaskCount, completedSubtaskCount } = task;
  const { listId, parentId, columnId, tagIds, completedAt, repeatOf } = task;
  return {
    ...{ title, priority, position, dueDate, occurrenceDate, subtaskCount, completedSubtaskCount },
    ...{ list: nameOf(listId), parent: nameOf(parentId), column: nameOf(columnId), repeatOf: nameOf(repeatOf) },
    tags: tagIds.map(nameOf).sort(),
    isCompleted: completedAt !== null,
  };
};

const trashShape = (item: TrashItem, nameOf: (id: string | null) => string | null) => ({
  ...item,
  id: nameOf(item.id),
  deletedAt: null,
  ...(item.kind === "task" && { listId: nameOf(item.listId), parentId: nameOf(item.parentId) }),
});

const must = <Data extends object>(answer: ({ ok: true } & Data) | { ok: false }): Data => {
  if (!answer.ok) throw new Error("The server did not answer");
  return answer;
};

/** Notes, and all about how a task repeats. The pages do not have these, only the detail. */
const repeatsOf = (rows: readonly { entity: string; id: string; fields?: Record<string, unknown> }[], nameOf: (id: string) => string | null) =>
  rows
    .flatMap(({ entity, id, fields }) => {
      if (entity !== "task" || !fields) return [];
      const { title, notes, rule, occurrenceDate, repeat } = fields;
      // As text once, because the server has times where the copy has text.
      return [{ key: [nameOf(id), title, occurrenceDate].join(" "), notes, rule, repeat: JSON.parse(JSON.stringify(repeat)) as unknown }];
    })
    .sort((a, b) => (a.key < b.key ? -1 : 1));

/** What all pages show, with names in place of the ids. */
async function pagesFromServer({ userId, names }: User) {
  const nameOf = (id: string | null) => (id === null ? null : (names.get(id) ?? "?"));
  const list = (tasks: ListedTask[]) => tasks.map((task) => shape(task, nameOf));
  const overview = await getListOverview(userId);
  const tags = await getTags(userId);
  const counts = await getOpenTaskCounts(userId);
  names.set(overview.inbox.id, "inbox");
  return {
    lists: overview.lists.map(({ id, name, folderId, view }) => [nameOf(id), name, nameOf(folderId), view]),
    folders: overview.folders.map(({ id, name }) => [nameOf(id), name]),
    columns: overview.columns.map(({ id, name, listId }) => [nameOf(id), name, nameOf(listId)]),
    tags: tags.map(({ id, name }) => [nameOf(id), name]),
    tasks: await Promise.all(
      [overview.inbox, ...overview.lists].map(async ({ id: listId }) => ({
        open: list(must(await getOpenTasks(userId, { listId })).tasks),
        completed: list(must(await getCompletedTasks(userId, { listId })).tasks),
        count: counts[listId] ?? 0,
      })),
    ),
    tagged: await Promise.all(tags.map(async ({ id: tagId }) => list(must(await getTaggedTasks(userId, { tagId })).tasks))),
    trash: must(await getTrash(userId, {})).items.map((item) => trashShape(item, nameOf)),
    repeats: repeatsOf(must(await pullChanges(userId, { since: null, forUser: userId })).rows, nameOf),
    found: await Promise.all(
      QUERIES.map(async (query) => must(await searchTasks(userId, { query })).tasks.map(({ title, match }) => [title, match])),
    ),
  };
}

function pagesFromCopy({ device, names }: User): Awaited<ReturnType<typeof pagesFromServer>> {
  const shown = device && screensFrom(device.getView().shown);
  if (!shown) throw new Error("The copy is not there");
  const { overview, tags, trash, tasks: state } = shown;
  names.set(overview.inbox.id, "inbox");
  const nameOf = (id: string | null) => (id === null ? null : (names.get(id) ?? "?"));
  const list = (tasks: ListedTask[]) => tasks.map((task) => shape(task, nameOf));
  return {
    lists: overview.lists.map(({ id, name, folderId, view }) => [nameOf(id), name, nameOf(folderId), view]),
    folders: overview.folders.map(({ id, name }) => [nameOf(id), name]),
    columns: overview.columns.map(({ id, name, listId }) => [nameOf(id), name, nameOf(listId)]),
    tags: tags.map(({ id, name }) => [nameOf(id), name]),
    tasks: [overview.inbox, ...overview.lists].map(({ id }) => ({
      open: list(openTasks(state, id)),
      completed: list(completedTasks(state, id)),
      count: state.lists.get(id)?.openCount ?? 0,
    })),
    tagged: tags.map(({ id }) => list(taggedTasks(state, id))),
    trash: trash.map((item) => trashShape(item, nameOf)),
    repeats: repeatsOf([...device.getView().shown.values()], nameOf),
    found: QUERIES.map((query) => [...searchCopy(state.tasks.values(), query)].map(([id, match]) => [state.tasks.get(id)?.title ?? "", match])),
  };
}

type Step = [what: string, act: (actions: Actions, ids: Ids) => Promise<unknown>];
const on = (dueDate: string) => ({ ...NO_DATES, dueDate });
const DAILY = "FREQ=DAILY";
const DAY = ["2030-01-07", "2030-01-08", "2030-01-09", "2030-01-10"] as const;

const add = (name: string, title: string, list = "inbox"): Step => [
  `add ${name}`,
  (actions, ids) => actions.addTask({ id: ids(name), listId: ids(list), title }),
];

const STEPS: Step[] = [
  ["add a folder", (a, ids) => a.addFolder({ id: ids("folder"), name: "Home" })],
  ["add a second folder", (a, ids) => a.addFolder({ id: ids("folder 2"), name: "Work" })],
  ["add a list", (a, ids) => a.addList({ id: ids("list"), name: " Shopping ", folderId: ids("folder") })],
  ["add a second list", (a, ids) => a.addList({ id: ids("list 2"), name: "Later", folderId: null })],
  ["add a list without a name", (a, ids) => a.addList({ id: ids("list 3"), name: " ", folderId: null })],
  ["add a list in no such folder", (a, ids) => a.addList({ id: ids("list 3"), name: "x", folderId: ids("nowhere") })],
  ["move the list", (a, ids) => a.changeListPlace({ id: ids("list 2"), folderId: null, target: { place: "before", id: ids("list") } })],
  ["move the folder", (a, ids) => a.changeFolderPlace({ id: ids("folder"), target: { place: "after", id: ids("folder 2") } })],
  ["rename the list", (a, ids) => a.changeListName({ id: ids("list"), name: "Groceries" })],
  ["add columns", (a, ids) => a.addColumn({ id: ids("column"), listId: ids("list"), name: "Now" })],
  ["add columns", (a, ids) => a.addColumn({ id: ids("column 2"), listId: ids("list"), name: "Soon" })],
  ["move a column", (a, ids) => a.changeColumnPlace({ id: ids("column 2"), target: { place: "start" } })],
  ["show a board", (a, ids) => a.changeListView({ id: ids("list"), view: "board" })],
  ["add a tag", (a, ids) => a.addTag({ id: ids("tag"), name: "#Food" })],
  ["add the tag again", (a, ids) => a.addTag({ id: ids("tag x"), name: "food" })],
  ["add another tag", (a, ids) => a.addTag({ id: ids("tag 2"), name: "café" })],
  ["rename to a taken name", (a, ids) => a.changeTagName({ id: ids("tag 2"), name: "FOOD" })],
  add("milk", "Buy oat milk", "list"),
  add("bread", "Bread, rye/spelt", "list"),
  add("cafe", "Meet at the Café"),
  add("gone", "To delete"),
  ["add to no such list", (a, ids) => a.addTask({ id: ids("x"), listId: ids("nowhere"), title: "x" })],
  ["add in a column", (a, ids) => a.addTask({ id: ids("eggs"), listId: ids("list"), title: "Eggs", columnId: ids("column"), place: "end" })],
  ["write notes", (a, ids) => a.changeTask({ id: ids("cafe"), notes: "bring milk and bread" })],
  ["empty a title", (a, ids) => a.changeTask({ id: ids("cafe"), title: "  " })],
  ["set a priority", (a, ids) => a.changeTask({ id: ids("milk"), priority: 3 })],
  ["add a subtask", (a, ids) => a.addSubtask({ id: ids("sub"), parentId: ids("milk"), title: "Look for rye milk" })],
  ["add a subtask", (a, ids) => a.addSubtask({ id: ids("sub 2"), parentId: ids("milk"), title: "Bag" })],
  ["add a subtask to a subtask", (a, ids) => a.addSubtask({ id: ids("sub 3"), parentId: ids("sub"), title: "x" })],
  ["move a subtask", (a, ids) => a.changeTaskPlace({ id: ids("sub 2"), target: { place: "before", id: ids("sub") } })],
  ["put a tag on", (a, ids) => a.putTagOnTask({ id: ids("milk"), tagId: ids("tag") })],
  ["put a tag on", (a, ids) => a.putTagOnTask({ id: ids("sub"), tagId: ids("tag") })],
  ["put a tag on", (a, ids) => a.putTagOnTask({ id: ids("cafe"), tagId: ids("tag 2") })],
  ["put no such tag on", (a, ids) => a.putTagOnTask({ id: ids("cafe"), tagId: ids("nowhere") })],
  ["take a tag off", (a, ids) => a.takeTagOffTask({ id: ids("cafe"), tagId: ids("tag 2") })],
  ["move to a column", (a, ids) => a.changeTaskPlace({ id: ids("milk"), columnId: ids("column 2") })],
  ["move after another", (a, ids) => a.changeTaskPlace({ id: ids("milk"), target: { place: "after", id: ids("bread") } })],
  ["move after nothing", (a, ids) => a.changeTaskPlace({ id: ids("milk"), target: { place: "after", id: ids("cafe") } })],
  ["move to a list", (a, ids) => a.changeTaskList({ id: ids("bread"), listId: ids("list 2") })],
  ["complete with subtasks", (a, ids) => a.markCompleted({ id: ids("milk") })],
  ["reopen", (a, ids) => a.markOpen({ id: ids("milk") })],
  ["complete", (a, ids) => a.markCompleted({ id: ids("eggs") })],
  ["complete nothing", (a, ids) => a.markCompleted({ id: ids("nowhere") })],
  ["set a date", (a, ids) => a.changeTaskDates({ id: ids("cafe"), ...on(DAY[0]) })],
  ["remove the date", (a, ids) => a.removeTaskDates({ id: ids("cafe"), changeId: ids("change 1") })],
  ["undo that", (a, ids) => a.undoTaskDates({ id: ids("cafe"), changeId: ids("change 1") })],
  ["a typed date", (a, ids) =>
    a.addTask({ id: ids("typed"), listId: ids("inbox"), title: "Call", ...on(DAY[1]), typed: { changeId: ids("change 2"), title: "Call 8 Jan" } })],
  ["kept as text", (a, ids) => a.undoTaskDates({ id: ids("typed"), changeId: ids("change 2") })],
  ["another typed date", (a, ids) =>
    a.addTask({ id: ids("typed 2"), listId: ids("inbox"), title: "Write", ...on(DAY[1]), typed: { changeId: ids("change 8"), title: "Write 8 Jan" } })],
  ["move it to a list", (a, ids) => a.changeTaskList({ id: ids("typed 2"), listId: ids("list") })],
  ["not kept as text there", (a, ids) => a.undoTaskDates({ id: ids("typed 2"), changeId: ids("change 8") })],
  ["a typed repeat with one date", (a, ids) =>
    a.addTask({
      ...{ id: ids("typed 3"), listId: ids("inbox"), title: "Pay", ...on(DAY[1]), rule: "FREQ=DAILY;COUNT=1" },
      typed: { changeId: ids("change 9"), title: "Pay every day once" },
    })],
  ["complete it", (a, ids) => a.completeTaskOccurrence({ id: ids("typed 3"), occurrenceDate: DAY[1], changeId: ids("change 10") })],
  ["not kept as text then", (a, ids) => a.undoTaskDates({ id: ids("typed 3"), changeId: ids("change 9") })],
  ["repeat without a date", (a, ids) => a.startTaskRepeat({ id: ids("typed"), rule: DAILY })],
  ["repeat", (a, ids) => a.startTaskRepeat({ id: ids("cafe"), rule: DAILY })],
  ["complete what repeats as a whole", (a, ids) => a.markCompleted({ id: ids("cafe") })],
  ["add a subtask", (a, ids) => a.addSubtask({ id: ids("sub 4"), parentId: ids("cafe"), title: "Coins" })],
  ["skip one", (a, ids) => a.skipTaskOccurrence({ id: ids("cafe"), occurrenceDate: DAY[0], changeId: ids("change 3") })],
  ["undo that", (a, ids) => a.undoTaskDates({ id: ids("cafe"), changeId: ids("change 3") })],
  ["complete one", (a, ids) => a.completeTaskOccurrence({ id: ids("cafe"), occurrenceDate: DAY[0], changeId: ids("change 4") })],
  ["undo that", (a, ids) => a.undoTaskDates({ id: ids("cafe"), changeId: ids("change 4") })],
  ["complete one", (a, ids) => a.completeTaskOccurrence({ id: ids("cafe"), occurrenceDate: DAY[0], changeId: ids("change 5") })],
  ["move a later one", (a, ids) => a.moveTaskOccurrence({ id: ids("cafe"), occurrenceDate: DAY[2], ...on(DAY[3]) })],
  ["count moved ones", (a, ids) => a.countMovedDates({ id: ids("cafe"), occurrenceDate: DAY[1] })],
  ["split", (a, ids) => a.changeTaskRepeat({ id: ids("cafe"), occurrenceDate: "2030-01-14", ...on("2030-01-14"), rule: "FREQ=WEEKLY", newTaskId: ids("split") })],
  ["end the new one", (a, ids) => a.endTaskRepeatBefore({ id: ids("split"), occurrenceDate: "2030-02-04", changeId: ids("change 6") })],
  ["move its first one", (a, ids) => a.changeTaskRepeat({ id: ids("split"), occurrenceDate: "2030-01-14", ...on("2030-01-31"), rule: "FREQ=MONTHLY" })],
  ["move it alone", (a, ids) => a.moveTaskOccurrence({ id: ids("split"), occurrenceDate: "2030-01-31", ...on("2030-01-30") })],
  ["move a later one", (a, ids) => a.moveTaskOccurrence({ id: ids("split"), occurrenceDate: "2030-03-31", ...on("2030-04-02") })],
  ["remove a repeating date", (a, ids) => a.removeTaskDates({ id: ids("split"), changeId: ids("change 7") })],
  ["undo that", (a, ids) => a.undoTaskDates({ id: ids("split"), changeId: ids("change 7") })],
  ["stop repeating", (a, ids) => a.stopTaskRepeat({ id: ids("split") })],
  ["delete a task", (a, ids) => a.deleteTask({ id: ids("gone") })],
  ["delete it again", (a, ids) => a.deleteTask({ id: ids("gone") })],
  ["delete a subtask", (a, ids) => a.deleteTask({ id: ids("sub 2") })],
  ["delete its task", (a, ids) => a.deleteTask({ id: ids("milk") })],
  ["delete a list", (a, ids) => a.deleteList({ id: ids("list 2") })],
  ["restore a task", (a, ids) => a.restoreTask({ id: ids("milk") })],
  ["delete a column", (a, ids) => a.removeColumn({ id: ids("column 2") })],
  ["delete a column again", (a, ids) => a.removeColumn({ id: ids("column 2") })],
  ["delete a folder", (a, ids) => a.removeFolder({ id: ids("folder") })],
  ["delete a tag", (a, ids) => a.removeTag({ id: ids("tag 2") })],
];

const LAST_STEPS: Step[] = [
  ["restore a list", (a, ids) => a.restoreList({ id: ids("list 2") })],
  ["delete for good", (a, ids) => a.deleteTaskForGood({ id: ids("sub 2") })],
  ["empty the trash", (a) => a.emptyTrash()],
];

/** The ids and times differ between the two users. */
function answerOf(answer: unknown, { names }: User) {
  if (typeof answer !== "object" || answer === null || !("status" in answer)) return answer;
  const { status, task, made, count } = answer as { status: string; task?: ListedTask; made?: ListedTask | null; count?: number };
  const nameOf = (id: string | null) => (id === null ? null : (names.get(id) ?? "?"));
  return { status, count, task: task && shape(task, nameOf), made: made ? shape(made, nameOf) : null };
}

it("does the same as the server, with the connection and without", { timeout: 60_000 }, async () => {
  const [onServer, onDevice] = [await newUser(), await newUser()];
  const [first, second] = [idsOf(), idsOf()];
  const left: User = { userId: onServer, actions: serverActions, ...first };
  const device = await Device.open(onDevice, serverOf(onDevice), ZONE);
  open.push(device);
  expect(await device.sync()).toBe("done");
  const taskNow = (id: string) => screensFrom(device.getView().shown)?.tasks.tasks.get(id);
  const right: User = { userId: onDevice, actions: deviceActions(device, serverActions, taskNow, () => ZONE), ...second, device };
  // The Inbox is there already, with an id that the server chose.
  const inboxes = await Promise.all([onServer, onDevice].map(async (userId) => (await getListOverview(userId)).inbox.id));
  const withInbox = (ids: Ids, inbox = "") => (name: string) => (name === "inbox" ? inbox : ids(name));

  const run = async ([, act]: Step, user: User, inbox: string | undefined) => {
    vi.mocked(requireSession).mockResolvedValue({ userId: user.userId });
    return answerOf(await act(user.actions, withInbox(user.ids, inbox)), user);
  };
  const compare = async (steps: Step[]) => {
    for (const step of steps) {
      const expected = await run(step, left, inboxes[0]);
      expect({ [step[0]]: await run(step, right, inboxes[1]) }).toEqual({ [step[0]]: expected });
      expect(pagesFromCopy(right), `after "${step[0]}"`).toEqual(await pagesFromServer(left));
    }
    return pagesFromServer(left);
  };

  connection.isUp = false;
  await device.sync();
  const pages = await compare(STEPS);
  expect(pages.trash.length).toBeGreaterThan(2);
  expect(pages.found.every((found) => found.length > 0)).toBe(true);
  await expect(right.actions.emptyTrash()).rejects.toThrow("no connection");

  connection.isUp = true;
  expect(await device.sync()).toBe("done");
  expect(device.getView().problems).toEqual([]);
  expect(pagesFromCopy(right)).toEqual(pages);
  expect(await pagesFromServer(right)).toEqual(pages);
  await compare(LAST_STEPS);
});
