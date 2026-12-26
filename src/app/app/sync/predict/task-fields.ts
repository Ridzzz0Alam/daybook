import type { LocalDate } from "@/lib/dates/local-date";
import type { StoredRepeat, TouchedOccurrence } from "@/modules/tasks/domain/repeats";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import type { Priority } from "@/modules/tasks/domain/tasks";

/** Dates as they come from the server: instants are text. */
type JsonDates = Omit<TaskDates, "dueAt" | "startAt"> & { dueAt: string | null; startAt: string | null };

type JsonRepeat = Omit<StoredRepeat, "rule" | "touched"> & {
  touched: (JsonDates & Pick<TouchedOccurrence, "originalDate" | "state">)[];
};

/** A task in the copy (`contracts/sync-protocol.md`, "Pull"). */
export type TaskFields = JsonDates & {
  title: string;
  notes: string;
  priority: Priority;
  listId: string;
  parentId: string | null;
  columnId: string | null;
  position: string;
  completed: boolean;
  completedAt: string | null;
  tags: Readonly<Record<string, true>>;
  rule: string | null;
  repeat: JsonRepeat | null;
  occurrenceDate: LocalDate | null;
  repeatOf: string | null;
  trashed: boolean;
  deletedAt: string | null;
  trashedWith: string | null;
};

const instant = (text: string | null) => (text === null ? null : new Date(text));

export const datesOf = ({ dueDate, dueAt, startDate, startAt, timeZone }: JsonDates): TaskDates => ({
  dueDate,
  dueAt: instant(dueAt),
  startDate,
  startAt: instant(startAt),
  timeZone,
});

export const toJson = ({ dueDate, dueAt, startDate, startAt, timeZone }: TaskDates): JsonDates => ({
  dueDate,
  dueAt: dueAt?.toISOString() ?? null,
  startDate,
  startAt: startAt?.toISOString() ?? null,
  timeZone,
});

export function repeatIn({ rule, repeat }: TaskFields): StoredRepeat | null {
  if (rule === null || !repeat) return null;
  const touched = repeat.touched.map((each) => ({ originalDate: each.originalDate, state: each.state, ...datesOf(each) }));
  return { ...repeat, rule, touched };
}

/** The fields of a task that repeats this way, with the dates of its current occurrence. */
export function repeating(stored: StoredRepeat, dates: TaskDates): Partial<TaskFields> {
  const { rule, startsOn, repeatsFrom, occurrenceDate, clockTime, timeZone, startDaysBefore, startTime } = stored;
  const touched = stored.touched
    .map((each) => ({ originalDate: each.originalDate, state: each.state, ...toJson(each) }))
    .sort((a, b) => (a.originalDate < b.originalDate ? -1 : 1));
  const repeat = { startsOn, repeatsFrom, occurrenceDate, clockTime, timeZone, startDaysBefore, startTime, touched };
  return { ...toJson(dates), occurrenceDate, rule, repeat };
}

/** The same for one that does not repeat. What is said about its occurrence stays. */
export const withDates = (dates: TaskDates): Partial<TaskFields> => ({ ...toJson(dates), rule: null, repeat: null });

export const completedAt = (at: string | null) => ({ completed: at !== null, completedAt: at });

export const inTrash = (deletedAt: string | null, trashedWith: string | null) => ({ trashed: deletedAt !== null, deletedAt, trashedWith });

/** What a new task has if the change that makes it does not say. */
export const NEW_TASK: Omit<TaskFields, "title" | "listId" | "position"> = {
  notes: "",
  priority: 0,
  parentId: null,
  columnId: null,
  tags: {},
  occurrenceDate: null,
  repeatOf: null,
  rule: null,
  repeat: null,
  ...toJson(NO_DATES),
  ...completedAt(null),
  ...inTrash(null, null),
};
