import { addDays, type LocalDate } from "@/lib/dates/local-date";
import { rangeOfDays } from "@/lib/dates/zoned";
import type { Db } from "@/lib/db/client";
import type { DeletionCursor } from "@/lib/db/deletion";
import { findTrashedLists } from "@/modules/lists/db/trash-queries";
import { findSettings } from "@/modules/settings/db/queries";
import { DEFAULT_TIME_ZONE } from "@/modules/settings/domain/settings";
import { findOverdueTasks, findTasksOnDays } from "@/modules/tasks/db/calendar-queries";
import { countOpenByColumn, findFirstOfColumns } from "@/modules/tasks/db/board-queries";
import { countCompleted, countOpenByList, findCompletedTasks, findOpenTasks } from "@/modules/tasks/db/queries";
import { findRepeats } from "@/modules/tasks/db/repeat-queries";
import { findListedTasks, findMatches } from "@/modules/tasks/db/search-queries";
import { findChanges, findCounter } from "@/modules/sync/db/queries";
import type { Position } from "@/modules/sync/domain/cursor";
import { readTasks } from "@/modules/tasks/db/sync-queries";
import { countTagged, findTaggedTasks } from "@/modules/tasks/db/tag-queries";
import { PAGE_ROWS } from "@/modules/sync/service/pull";
import { countDeletedWith, findTrashedTasks } from "@/modules/tasks/db/trash-queries";
import { toTsQuery } from "@/modules/tasks/domain/search";
import { FIRST_IN_COLUMN } from "@/modules/tasks/service/board";
import { PAGE_SIZE } from "@/modules/tasks/service/task-pages";
import { TRASH_PAGE_SIZE } from "@/modules/trash/service/trash-page";
import { TODAY, WORDS } from "./rows";
import type { SpeedUser } from "./write";

/** The pages ask for one row more than they show, to know whether there is a next page. */
const LIMIT = PAGE_SIZE + 1;
const TRASH_LIMIT = TRASH_PAGE_SIZE + 1;

export type Target = SpeedUser & {
  /** Rows in the middle of a list, its completed tasks, a tag and the trash, where a later page starts. */
  middle: { open: { position: string; id: string }; completed: { completedAt: Date; id: string }; tagged: { id: string }; trash: DeletionCursor };
  /** The tasks on the first page of a search, and of the trash. */
  foundIds: string[];
  trashedIds: string[];
  /** Every repeating task: the most that the calendar can ask for because of later dates alone. */
  repeatingIds: string[];
  /** The last thing that changed, which is where a device is that has everything, and the tasks on the first page of a download. */
  lastChange: Position;
  downloadedIds: string[];
};

const tasksOn = (db: Db, userId: string, from: LocalDate, days: number) => {
  const to = addDays(from, days - 1);
  return findTasksOnDays(db, userId, { from, to }, rangeOfDays(from, to, DEFAULT_TIME_ZONE));
};

function search(db: Db, userId: string, word: string) {
  const anywhere = toTsQuery(word, "anywhere");
  const inTitle = toTsQuery(word, "title");
  if (!anywhere || !inTitle) throw new Error("There is no word to search for");
  return findMatches(db, userId, { anywhere, inTitle }, undefined, LIMIT);
}

/** `tasksPerUser` is what `makeUserRows` was called with: the middles follow from its shares. */
export async function findTarget(db: Db, user: SpeedUser, tasksPerUser: number): Promise<Target> {
  const { userId, bigList, doneList, bigTag } = user;
  const open = (await findOpenTasks(db, userId, { listId: bigList }, undefined, tasksPerUser / 4)).at(-1);
  const done = (await findCompletedTasks(db, userId, doneList, undefined, tasksPerUser / 10)).at(-1);
  const tagged = (await findTaggedTasks(db, userId, bigTag, undefined, tasksPerUser / 20)).at(-1);
  const trashed = await findTrashedTasks(db, userId, undefined, tasksPerUser / 40);
  const trash = trashed.at(-1);
  const changes = await findChanges(db, userId, null, 2 * tasksPerUser);
  const lastChange = changes.at(-1);
  if (!open || !done?.completedAt || !tagged || !trash?.deletedAt || !lastChange) throw new Error("The speed user has no tasks");
  return {
    ...user,
    middle: {
      open: { position: open.position, id: open.id },
      completed: { completedAt: done.completedAt, id: done.id },
      tagged: { id: tagged.id },
      trash: { deletedAt: trash.deletedAt, id: trash.id },
    },
    foundIds: (await search(db, userId, WORDS.some)).slice(0, PAGE_SIZE).map(({ id }) => id),
    repeatingIds: [...(await findRepeats(db, userId)).keys()],
    trashedIds: trashed.slice(0, TRASH_PAGE_SIZE).map(({ id }) => id),
    lastChange,
    downloadedIds: changes.filter(({ entity }) => entity === "task").slice(0, PAGE_ROWS).map(({ id }) => id),
  };
}

/** Postgres takes either to look up tasks by their ids. */
const BY_ID = ["tasks_id_user_id_key", "tasks_pkey"];

export type PageQuery = {
  page: "List" | "Board" | "Tag" | "Search" | "Trash" | "Calendar" | "Sync";
  name: string;
  /** Which of its statements is measured, if it sends several. */
  statement?: number;
  /** The index that must find the rows of the page, or several that are as good. The integration test checks it. */
  index?: string | string[];
  run: (db: Db, target: Target) => Promise<unknown>;
};

/** The queries on tasks behind the pages that the spec names, as the services call them. */
export const PAGE_QUERIES: PageQuery[] = [
  {
    page: "List",
    name: "open tasks, first page",
    index: "tasks_open_idx",
    run: (db, { userId, bigList }) => findOpenTasks(db, userId, { listId: bigList }, undefined, LIMIT),
  },
  {
    page: "List",
    name: "open tasks, from the middle",
    index: "tasks_open_idx",
    run: (db, { userId, bigList, middle }) => findOpenTasks(db, userId, { listId: bigList }, middle.open, LIMIT),
  },
  {
    page: "List",
    name: "completed tasks, first page",
    index: "tasks_completed_idx",
    run: (db, { userId, doneList }) => findCompletedTasks(db, userId, doneList, undefined, LIMIT),
  },
  {
    page: "List",
    name: "completed tasks, from the middle",
    index: "tasks_completed_idx",
    run: (db, { userId, doneList, middle }) => findCompletedTasks(db, userId, doneList, middle.completed, LIMIT),
  },
  { page: "List", name: "number of completed tasks", run: (db, { userId, doneList }) => countCompleted(db, userId, doneList) },
  { page: "List", name: "open tasks of each list (sidebar)", run: (db, { userId }) => countOpenByList(db, userId) },
  {
    page: "Board",
    name: "first tasks of each column",
    run: (db, { userId, bigList }) => findFirstOfColumns(db, userId, bigList, FIRST_IN_COLUMN + 1),
  },
  { page: "Board", name: "number of tasks in each column", run: (db, { userId, bigList }) => countOpenByColumn(db, userId, bigList) },
  {
    page: "Tag",
    name: "tag on 1 in 200 tasks, first page",
    index: "task_tags_pkey",
    run: (db, { userId, smallTag }) => findTaggedTasks(db, userId, smallTag, undefined, LIMIT),
  },
  {
    page: "Tag",
    name: "tag on 1 in 10 tasks, first page",
    run: (db, { userId, bigTag }) => findTaggedTasks(db, userId, bigTag, undefined, LIMIT),
  },
  {
    page: "Tag",
    name: "tag on 1 in 10 tasks, from the middle",
    run: (db, { userId, bigTag, middle }) => findTaggedTasks(db, userId, bigTag, middle.tagged, LIMIT),
  },
  {
    page: "Tag",
    name: "number of tasks, tag on 1 in 10",
    index: BY_ID,
    run: (db, { userId, bigTag }) => countTagged(db, userId, bigTag),
  },
  {
    page: "Search",
    name: "word in 1 in 200 tasks",
    index: "tasks_search_idx",
    run: (db, { userId }) => search(db, userId, WORDS.few),
  },
  { page: "Search", name: "word in 4 in 100 tasks", run: (db, { userId }) => search(db, userId, WORDS.some) },
  { page: "Search", name: "word in every task (may read the whole table)", run: (db, { userId }) => search(db, userId, WORDS.most) },
  { page: "Search", name: "tasks of one page of matches", run: (db, { userId, foundIds }) => findListedTasks(db, userId, foundIds) },
  {
    page: "Trash",
    name: "deleted tasks, first page",
    index: "tasks_trash_idx",
    run: (db, { userId }) => findTrashedTasks(db, userId, undefined, TRASH_LIMIT),
  },
  {
    page: "Trash",
    name: "deleted tasks, from the middle",
    index: "tasks_trash_idx",
    run: (db, { userId, middle }) => findTrashedTasks(db, userId, middle.trash, TRASH_LIMIT),
  },
  { page: "Trash", name: "deleted lists", run: (db, { userId }) => findTrashedLists(db, userId, undefined, TRASH_LIMIT) },
  {
    page: "Trash",
    name: "number of tasks deleted with each item",
    run: (db, { userId, trashedIds }) => countDeletedWith(db, userId, trashedIds),
  },
  ...(
    [
      ["month, six weeks", 42],
      ["agenda, 30 days", 30],
      ["timeline, 28 days", 28],
      ["week", 7],
      ["three days", 3],
      ["day", 1],
    ] as const
  ).map(
    ([name, days]): PageQuery => ({
      page: "Calendar",
      name,
      index: "tasks_due_date_idx",
      run: (db, { userId }) => tasksOn(db, userId, TODAY, days),
    }),
  ),
  { page: "Calendar", name: "the user's settings", run: (db, { userId }) => findSettings(db, userId) },
  { page: "Calendar", name: "366 days, the most in one request", run: (db, { userId }) => tasksOn(db, userId, TODAY, 366) },
  {
    page: "Calendar",
    name: "overdue tasks",
    run: (db, { userId }) => findOverdueTasks(db, userId, { today: TODAY, now: new Date(`${TODAY}T11:00:00Z`) }),
  },
  {
    page: "Calendar",
    name: "rules of the repeating tasks",
    index: BY_ID,
    statement: 0,
    run: (db, { userId }) => findRepeats(db, userId),
  },
  {
    page: "Calendar",
    name: "skipped and moved dates",
    statement: 1,
    run: (db, { userId }) => findRepeats(db, userId),
  },
  { page: "Calendar", name: "tasks with later dates only, 300 at most", run: (db, { userId, repeatingIds }) => findListedTasks(db, userId, repeatingIds) },
  { page: "Sync", name: "number of the last change", run: (db, { userId }) => findCounter(db, userId) },
  {
    page: "Sync",
    name: "what changed, when nothing did",
    index: "sync_changes_seq_idx",
    run: (db, { userId, lastChange }) => findChanges(db, userId, lastChange, PAGE_ROWS + 1),
  },
  {
    page: "Sync",
    name: "first page of a download",
    index: "sync_changes_seq_idx",
    run: (db, { userId }) => findChanges(db, userId, null, PAGE_ROWS + 1),
  },
  // No index to check for these two: 500 of the few tasks in the integration test are so many that Postgres may as well read the whole table.
  { page: "Sync", name: "tasks of that page", statement: 0, run: (db, { userId, downloadedIds }) => readTasks(db, userId, downloadedIds) },
  {
    page: "Sync",
    name: "tags of those tasks",
    statement: 1,
    run: (db, { userId, downloadedIds }) => readTasks(db, userId, downloadedIds),
  },
];
