import { generateKeyBetween } from "fractional-indexing";
import type { MoveTarget } from "@/lib/db/ordering";
import { type Hlc, laterHlc } from "@/modules/sync/domain/hlc";
import type { Clocks, Fields } from "@/modules/sync/domain/merge";
import type { SyncedEntity } from "@/modules/sync/domain/protocol";
import type { Row } from "../device-db";
import { keyOf } from "../device-store";
import type { TaskFields } from "./task-fields";
import type { Undo } from "./undo";

export type TaskRow = { id: string; fields: TaskFields & Fields; clocks: Clocks };

/** What tasks and lists can be looked up by. */
type Group = "list" | "parent" | "column" | "copy" | "trash" | "kind";

function groupsOf({ entity, fields }: Row): string[] {
  if (entity !== "task") return [`kind ${entity}`];
  const { listId, parentId, columnId, repeatOf, trashedWith } = fields as TaskFields;
  const groups = [`list ${listId}`];
  if (parentId) groups.push(`parent ${parentId}`);
  if (columnId) groups.push(`column ${columnId}`);
  if (repeatOf) groups.push(`copy ${repeatOf}`);
  if (trashedWith) groups.push(`trash ${trashedWith}`);
  return groups;
}

/**
 * The rows of the copy while waiting changes are applied to them. The rows that came in stay as they are, and those that no change touches are
 * the same objects afterwards.
 */
export class Draft {
  readonly rows: Map<string, Row>;
  /** New tags that turned out to be another one. */
  mergedTags = new Map<string, string>();
  /** What the changes say about `Undos`. */
  undos = new Map<string, Undo | null>();
  /** The keys of the rows of each group. Made when the first change needs it. */
  private groups: Map<string, Set<string>> | null = null;
  /** What was there before the change that is being applied. */
  private before: [string, Row | undefined][] = [];

  constructor(rows: ReadonlyMap<string, Row>) {
    this.rows = new Map(rows);
  }

  /** Does all of a change or, if `work` says no, nothing of it, like the transaction on the server. */
  attempt(work: () => boolean): boolean {
    this.before = [];
    const [undos, mergedTags] = [new Map(this.undos), new Map(this.mergedTags)];
    if (work()) return true;
    for (const [key, row] of this.before.reverse()) this.write(key, row);
    this.undos = undos;
    this.mergedTags = mergedTags;
    return false;
  }

  get(entity: SyncedEntity, id: string): Row | undefined {
    return this.rows.get(keyOf({ entity, id }));
  }

  put(row: Row): void {
    this.replace(keyOf(row), row);
  }

  remove(entity: SyncedEntity, id: string): void {
    this.replace(keyOf({ entity, id }), undefined);
  }

  /** Changes fields of something that is there. */
  change(entity: SyncedEntity, id: string, fields: Fields, clocks?: Clocks): void {
    const row = this.get(entity, id);
    if (row) this.put({ ...row, fields: { ...row.fields, ...fields }, clocks: clocks ?? row.clocks });
  }

  task(id: string): TaskRow | undefined {
    return this.get("task", id) as TaskRow | undefined;
  }

  changeTask(id: string, fields: Partial<TaskFields>, clocks?: Clocks): void {
    this.change("task", id, fields, clocks);
  }

  /** Gives the clock of a change to what it changed besides what it says, unless that has a later one. */
  stamp(id: string, groups: string[], hlc: Hlc): void {
    const row = this.task(id);
    if (!row) return;
    const later = groups.map((group) => [group, laterHlc(row.clocks[group] ?? null, hlc) ?? hlc]);
    this.changeTask(id, {}, { ...row.clocks, ...Object.fromEntries(later) });
  }

  /** The tasks of a list, the subtasks of a task, the copies of a task and so on, in the trash or not. */
  tasksBy(group: Exclude<Group, "kind">, id: string): TaskRow[] {
    return this.members(group, id) as (Row & TaskRow)[];
  }

  all(entity: Exclude<SyncedEntity, "task">): Row[] {
    return this.members("kind", entity);
  }

  /** The key for a place among the tasks of a list, as the server finds it: those in the trash keep theirs. */
  position(listId: string, target: MoveTarget, movingId?: string): string | undefined {
    const others = this.tasksBy("list", listId).filter(({ id, fields }) => fields.parentId === null && id !== movingId);
    const nearest = (isNearer: (a: string, b: string) => boolean, from?: string) =>
      others.reduce<string | null>((found, { fields: { position } }) => {
        if (from !== undefined && !isNearer(from, position)) return found;
        return found === null || isNearer(position, found) ? position : found;
      }, null);
    const lower = (a: string, b: string) => a < b;
    const higher = (a: string, b: string) => a > b;
    if (target.place === "start") return generateKeyBetween(null, nearest(lower));
    if (target.place === "end") return generateKeyBetween(nearest(higher), null);
    const key = others.find(({ id, fields }) => id === target.id && !fields.trashed)?.fields.position;
    if (key === undefined) return undefined;
    return target.place === "after" ? generateKeyBetween(key, nearest(lower, key)) : generateKeyBetween(nearest(higher, key), key);
  }

  private members(group: Group, id: string): Row[] {
    if (!this.groups) {
      this.groups = new Map();
      for (const [key, row] of this.rows) this.join(key, row);
    }
    return [...(this.groups.get(`${group} ${id}`) ?? [])].flatMap((key) => this.rows.get(key) ?? []);
  }

  private join(key: string, row: Row): void {
    for (const group of groupsOf(row)) {
      const members = this.groups?.get(group);
      if (members) members.add(key);
      else this.groups?.set(group, new Set([key]));
    }
  }

  private replace(key: string, row: Row | undefined): void {
    this.before.push([key, this.rows.get(key)]);
    this.write(key, row);
  }

  private write(key: string, row: Row | undefined): void {
    const old = this.rows.get(key);
    if (old && this.groups) for (const group of groupsOf(old)) this.groups.get(group)?.delete(key);
    if (row) {
      this.rows.set(key, row);
      if (this.groups) this.join(key, row);
    } else this.rows.delete(key);
  }
}
