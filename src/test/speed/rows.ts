import { generateNKeysBetween } from "fractional-indexing";
import { addDays, type LocalDate } from "@/lib/dates/local-date";
import { createUuidV7Generator } from "@/lib/ids/uuidv7";
import type { listColumns, lists } from "@/modules/lists/db/schema";
import type { tags } from "@/modules/tags/db/schema";
import type { taskOccurrences, taskRepeats } from "@/modules/tasks/db/schedule-schema";
import type { tasks, taskTags } from "@/modules/tasks/db/schema";

export const LISTS = { inbox: "Inbox", big: "Everything", done: "Finished", home: "Home", old: "Old project" } as const;
export const TAGS = { big: "often", small: "seldom" } as const;
/** The board columns of the list `big`. One task in five is in none, and as many in each of these. */
export const COLUMNS = ["Next", "Doing", "Waiting", "Review"] as const;
/** Words to search for. `most` is in every title; `some` finds 4 in 100 tasks, and `few` 1 in 200. */
export const WORDS = { most: "task", some: "invoice", few: "passport" } as const;

/** The day on which the calendar is measured. A year of dates is before it, and one after it. */
export const TODAY: LocalDate = "2026-12-01";
const FIRST_DUE: LocalDate = "2025-12-01";
const DAYS_WITH_DUE = 730;

type ListKey = keyof typeof LISTS;
type State = "open" | "completed" | "deleted" | "deleted with its list";

/** Where the tasks are, in parts of all of them. The part that is left is subtasks of the open tasks in `home`. */
export const PARTS: { list: ListKey; state: State; share: number }[] = [
  { list: "big", state: "open", share: 0.5 },
  { list: "done", state: "completed", share: 0.2 },
  { list: "inbox", state: "open", share: 0.05 },
  { list: "home", state: "open", share: 0.05 },
  { list: "home", state: "deleted", share: 0.05 },
  { list: "old", state: "deleted with its list", share: 0.05 },
];

const HOUR = 60 * 60 * 1000;
const FIRST_MADE = Date.UTC(2025, 0, 1);
const LAST_CHANGE = Date.UTC(2026, 11, 1);
const LIST_DELETED = new Date(LAST_CHANGE);
/** A prime, to take tasks in an order in which neighbours come from different lists. */
const STRIDE = 7919;

const VERBS = ["Call", "Send", "Buy", "Check", "Plan", "Write", "Fix", "Book", "Clean", "Read", "Order"];
const THINGS = ["dentist", "report", "groceries", "bicycle", "holiday", "letter", "kitchen", "meeting", "garden", "present", "tickets", "budget", "car"];
const pick = (words: string[], n: number) => words[n % words.length] ?? "";

function textOf(n: number) {
  const special = n % 50 === 0 ? ` ${WORDS.some}` : n % 200 === 7 ? ` ${WORDS.few}` : "";
  const sentences = Array.from({ length: 6 }, (_, i) => `${pick(VERBS, n + i)} the ${pick(THINGS, n * 3 + i)} before the ${pick(THINGS, n + 5 * i)}.`);
  const notes = n % 50 === 25 ? `Look at the ${WORDS.some} first.` : n % 3 === 0 ? sentences.join(" ") : "";
  return { title: `Task ${n}: ${pick(VERBS, n)} ${pick(THINGS, n)}${special}`, notes };
}

function stateOf(state: State, n: number, id: string, listId: string) {
  const at = new Date(LAST_CHANGE - n * 60_000);
  switch (state) {
    case "open":
      return {};
    case "completed":
      return { completedAt: at };
    case "deleted":
      return { deletedAt: at, deletionId: id };
    case "deleted with its list":
      return { deletedAt: LIST_DELETED, deletionId: listId };
  }
}

/** One task in three that is not a subtask has a date: all-day or at a time, and one in five of them a start too. */
function datesOf(n: number) {
  if (n % 3 !== 0) return undefined;
  const nth = n / 3;
  // 13 has no factor in common with the days, so they all get as many.
  const day = addDays(FIRST_DUE, (nth * 13) % DAYS_WITH_DUE);
  const hasStart = nth % 5 === 0;
  // Two by two: 13 and the number of days would give a day only one kind if it went by turns.
  return Math.floor(nth / 2) % 2 === 0 ? allDay(day, hasStart) : timed(day, hasStart);
}

const START_DAYS = 3;
const allDay = (day: LocalDate, hasStart: boolean) => ({ dueDate: day, startDate: hasStart ? addDays(day, -START_DAYS) : null });
const timed = (day: LocalDate, hasStart: boolean) => ({
  dueAt: new Date(`${day}T09:00:00Z`),
  startAt: hasStart ? new Date(`${day}T08:00:00Z`) : null,
  timeZone: "UTC",
});

const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

/** The rule of a task that is due on this day, with the next date skipped and the one after it moved by a day. */
function repeatOf(row: { id: string; userId: string } & NonNullable<ReturnType<typeof datesOf>>, nth: number) {
  const isTimed = "dueAt" in row;
  const day = isTimed ? row.dueAt.toISOString().slice(0, 10) : row.dueDate;
  const hasStart = Boolean(isTimed ? row.startAt : row.startDate);
  const weekday = WEEKDAYS[new Date(day).getUTCDay()];
  const [rule, days] = (
    [
      ["FREQ=DAILY", 1],
      [`FREQ=WEEKLY;BYDAY=${weekday}`, 7],
      [`FREQ=WEEKLY;INTERVAL=2;BYDAY=${weekday}`, 14],
      ["FREQ=DAILY;INTERVAL=30", 30],
    ] as const
  )[nth % 4];
  const own = { taskId: row.id, userId: row.userId };
  const moved = addDays(day, 2 * days + 1);
  return {
    day,
    repeat: {
      ...own,
      rule,
      startsOn: day,
      repeatsFrom: day,
      clockTime: isTimed ? "09:00" : null,
      timeZone: isTimed ? "UTC" : null,
      startDaysBefore: hasStart ? (isTimed ? 0 : START_DAYS) : null,
      startTime: isTimed && hasStart ? "08:00" : null,
    },
    occurrences: [
      { ...own, originalDate: addDays(day, days), state: "skipped" as const },
      { ...own, originalDate: addDays(day, 2 * days), state: "moved" as const, ...(isTimed ? timed(moved, false) : allDay(moved, false)) },
    ],
  };
}

export type UserRows = {
  lists: (typeof lists.$inferInsert)[];
  columns: (typeof listColumns.$inferInsert)[];
  tags: (typeof tags.$inferInsert)[];
  /** Subtasks come last, so that their tasks are there before them. */
  tasks: (typeof tasks.$inferInsert)[];
  taskTags: (typeof taskTags.$inferInsert)[];
  repeats: (typeof taskRepeats.$inferInsert)[];
  occurrences: (typeof taskOccurrences.$inferInsert)[];
};

/** Everything one user has: `count` tasks and subtasks, half of them open tasks in one list. Only the ids are random. */
export function makeUserRows(userId: string, count: number): UserRows {
  // Tasks made an hour apart, so that the order of the ids has nothing to do with the order in a list.
  let time = FIRST_MADE;
  const nextId = createUuidV7Generator({ now: () => (time += HOUR) });

  const listIds = { inbox: nextId(), big: nextId(), done: nextId(), home: nextId(), old: nextId() };
  const keys = Object.keys(LISTS) as ListKey[];
  const listPositions = generateNKeysBetween(null, null, keys.length);
  const listRows = keys.map((key, index) => ({
    id: listIds[key],
    userId,
    name: LISTS[key],
    position: listPositions[index],
    isInbox: key === "inbox",
    ...(key === "old" && { deletedAt: LIST_DELETED, deletionId: listIds.old }),
  }));

  const columnPositions = generateNKeysBetween(null, null, COLUMNS.length);
  const columnRows = COLUMNS.map((name, index) => ({
    id: nextId(),
    userId,
    listId: listIds.big,
    name,
    position: columnPositions[index],
  }));

  // One run of keys for all lists: within each list they are in order, and no two are the same.
  const positions = generateNKeysBetween(null, null, count);
  const places = PARTS.flatMap((part) => Array.from({ length: Math.round(count * part.share) }, () => part));
  const made = places.map((_, n) => {
    const place = (n * STRIDE) % places.length;
    const { list, state } = places[place];
    const id = nextId();
    const listId = listIds[list];
    const columnId = list === "big" ? columnRows[n % (COLUMNS.length + 1)]?.id : undefined;
    const row = { id, userId, listId, columnId, position: positions[place], priority: priorityOf(n), ...textOf(n) };
    return { list, state, dates: datesOf(n), row: { ...row, ...stateOf(state, n, id, listId) } };
  });
  // 3 in 100 tasks repeat, taken evenly from the open ones with a date.
  const repeating = made
    .flatMap(({ state, dates, row }) => (state === "open" && dates ? [{ id: row.id, userId, ...dates }] : []))
    .filter((_, index) => index % 6 === 0)
    .slice(0, Math.round(count * 0.03))
    .map(repeatOf);
  const occurrenceDates = new Map(repeating.map(({ day, repeat }) => [repeat.taskId, day]));
  const parents = made.filter(({ list, state }) => list === "home" && state === "open").map(({ row }) => row);
  const subtasks = Array.from({ length: count - made.length }, (_, index) => {
    const n = made.length + index;
    const parent = parents[index % parents.length];
    return {
      id: nextId(),
      userId,
      listId: parent.listId,
      parentId: parent.id,
      position: positions[n],
      priority: priorityOf(n),
      ...textOf(n),
      ...stateOf(index % 2 === 0 ? "completed" : "open", n, "", ""),
    };
  });
  const dated = made.map(({ row, dates }) => ({ ...row, ...dates, occurrenceDate: occurrenceDates.get(row.id) }));
  const taskRows = [...dated, ...subtasks];

  // `often` is on 1 in 10 tasks, `seldom` on 1 in 200, and the others on 1 in 40 each.
  const tagRows = [TAGS.big, TAGS.small, "work", "family", "waiting", "money"].map((name) => ({ id: nextId(), userId, name }));
  const [often, seldom, ...others] = tagRows;
  const tagged = taskRows.flatMap(({ id: taskId }, n) => {
    const own = [n % 10 === 1 && often, n % 200 === 3 && seldom, n % 10 === 5 && others[Math.floor(n / 10) % others.length]];
    return own.flatMap((tag) => (tag ? [{ userId, tagId: tag.id, taskId }] : []));
  });

  return {
    lists: listRows,
    columns: columnRows,
    tags: tagRows,
    tasks: taskRows,
    taskTags: tagged,
    repeats: repeating.map(({ repeat }) => repeat),
    occurrences: repeating.flatMap(({ occurrences }) => occurrences),
  };
}

const priorityOf = (n: number) => (n % 4) as 0 | 1 | 2 | 3;
