import { compareHlc, type Hlc, laterHlc, parseHlc } from "./hlc";

/**
 * The fields that devices can set, in groups. The fields of a group belong together: a change has all of them or none, and they
 * have one clock. So the date from one device never gets the time zone from another.
 */
export const FIELD_GROUPS = {
  folder: { name: ["name"], place: ["position"] },
  list: { name: ["name"], place: ["folderId", "position"], view: ["view"], trash: ["trashed"] },
  column: { name: ["name"], place: ["listId", "position"] },
  tag: { name: ["name"] },
  task: {
    title: ["title"],
    notes: ["notes"],
    priority: ["priority"],
    completed: ["completed"],
    dates: ["dueDate", "dueAt", "startDate", "startAt", "timeZone", "rule"],
    place: ["listId", "parentId", "columnId", "position"],
    trash: ["trashed"],
  },
  noteVersion: { dismissed: ["dismissed"] },
} as const satisfies Record<string, Record<string, readonly string[]>>;

export type Entity = keyof typeof FIELD_GROUPS;

export type Fields = Readonly<Record<string, unknown>>;

/** The clock of the last change that won, by group. A tag of a task has its own: `tag:<id>`. */
export type Clocks = Readonly<Record<string, Hlc>>;

export type Merged = {
  /** What the change sets. Fields that lost are left out. */
  fields: Fields;
  /** The tags that the change puts on the task (`true`) or takes off. */
  tags: Readonly<Record<string, boolean>>;
  clocks: Clocks;
  /** The groups for which something later was there. */
  lost: readonly string[];
};

const own = (record: object, key: string) => Object.hasOwn(record, key);

const isEntity = (name: string): name is Entity => own(FIELD_GROUPS, name);

function isTags(value: unknown): value is Record<string, boolean> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return entries.length > 0 && entries.every(([id, isOn]) => id !== "" && typeof isOn === "boolean");
}

/** The groups that the fields of a change are in, or `null` if a field is unknown or a group is not complete. */
function groupsOf(entity: Entity, fields: Fields): [string, readonly string[]][] | null {
  const groups = Object.entries<readonly string[]>(FIELD_GROUPS[entity]).filter(([, names]) => names.some((name) => own(fields, name)));
  const known = new Set(groups.flatMap(([, names]) => names));
  const isComplete = [...known].every((name) => own(fields, name));
  return isComplete && Object.keys(fields).every((name) => known.has(name)) ? groups : null;
}

/**
 * What a change does to something with these clocks: each group goes to the later change. Any order of the same changes leads to the
 * same result, and doing one again changes nothing. `null` if the change is not allowed as it is.
 */
export function mergeFields(entity: string, clocks: Clocks, change: { fields: Fields; hlc: Hlc }): Merged | null {
  if (!isEntity(entity)) return null;
  const { tags, ...rest } = change.fields;
  const hasTags = own(change.fields, "tags");
  if (hasTags && (entity !== "task" || !isTags(tags))) return null;
  const groups = groupsOf(entity, rest);
  if (!groups || (groups.length === 0 && !hasTags) || !parseHlc(change.hlc)) return null;

  const isLater = (key: string) => !own(clocks, key) || compareHlc(change.hlc, clocks[key]) > 0;
  const won = groups.filter(([group]) => isLater(group));
  const wonTags = (hasTags ? Object.entries(tags as Record<string, boolean>) : []).filter(([id]) => isLater(tagClock(id)));
  const keys = [...won.map(([group]) => group), ...wonTags.map(([id]) => tagClock(id))];
  const all = [...groups.map(([group]) => group), ...(hasTags ? Object.keys(tags as object).map(tagClock) : [])];

  return {
    fields: Object.fromEntries(won.flatMap(([, names]) => names.map((name) => [name, rest[name]]))),
    tags: Object.fromEntries(wonTags),
    clocks: { ...clocks, ...Object.fromEntries(keys.map((key) => [key, change.hlc])) },
    lost: all.filter((key) => !keys.includes(key) && clocks[key] !== change.hlc),
  };
}

/** The key of the clock that a tag of a task has. */
export const tagClock = (id: string) => `tag:${id}`;

type Notes = { text: string; hlc: Hlc | null };

/**
 * The text to keep as an earlier version when notes change, or `null`. `basedOn` is the clock of the notes that the user had
 * when they wrote. If other notes are there now, nobody has seen both texts, and the one that loses would be gone.
 */
export function notesToKeep(current: Notes, change: { text: string; hlc: Hlc; basedOn: Hlc | null }): string | null {
  if (current.hlc === change.basedOn || current.hlc === change.hlc) return null;
  // A device knows its own earlier changes, also if the server gave one of them another clock.
  if (current.hlc !== null && parseHlc(current.hlc)?.deviceId === parseHlc(change.hlc)?.deviceId) return null;
  const loser = laterHlc(current.hlc, change.hlc) === change.hlc ? current.text : change.text;
  return loser === "" || current.text === change.text ? null : loser;
}
