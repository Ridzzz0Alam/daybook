import { eq } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import { afterAll, describe, expect, it, vi } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { tasks } from "@/modules/tasks/db/schema";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import { deleteListForGood, deleteTaskForGood } from "@/modules/trash/service/trash";
import { type Change, type Copy, copyOf, day, due, place, takeOver } from "@/test/sync-device";
import { laterHlc, nextHlc } from "../domain/hlc";
import type { Fields } from "../domain/merge";
import { pullChanges } from "./pull";
import { pushChanges, type PushResult } from "./push";

/*
 * Devices that work at the same time, over a network that loses requests and answers, repeats them and is late. At the end all must hold the
 * same, and nothing may be lost. A failure prints its seed. `SYNC_SEEDS=7,8` runs these seeds instead of the usual ones.
 */

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mocked(getDb).mockReturnValue(db);

afterAll(deleteUsers);

const SEEDS = process.env.SYNC_SEEDS?.split(",").map(Number) ?? [1, 2, 3, 4, 5, 6];
const STEPS = 120;
const DAY = "2027-03-01";

/** Numbers that are the same for the same seed (mulberry32). */
function randomOf(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const below = (count: number) => Math.floor(next() * count);
  return { below, chance: (part: number) => next() < part, pick: <Item>(items: Item[]) => items[below(items.length)] };
}

type Random = ReturnType<typeof randomOf>;

class SimulatedDevice {
  copy: Copy = new Map();
  waiting: Change[] = [];
  /** Requests that the network still has, and can deliver at any time, more than once. */
  late: Change[][] = [];
  private cursor: string | null = null;
  private latest: string | null = null;

  constructor(
    readonly userId: string,
    readonly name: string,
    /** How wrong the clock of the device is. */
    private readonly skew: number,
    private readonly made: Map<string, Change>,
    private readonly answers: Map<string, PushResult>,
  ) {}

  private add(change: Record<string, unknown>): void {
    this.latest = nextHlc(this.latest, Date.now() + this.skew, this.name);
    const made = { id: uuidv7(), hlc: this.latest, ...change };
    this.waiting.push(made);
    this.made.set(made.id, made);
  }

  private of(entity: string, isRight: (fields: Fields) => boolean = () => true): string[] {
    return [...this.copy].flatMap(([key, row]) => (key.startsWith(`${entity} `) && isRight(row.fields) ? [key.slice(entity.length + 1)] : []));
  }

  private position = (random: Random) => generateKeyBetween(random.pick(["a0", "a1", "a2", "a3"]) ?? null, null);

  /** Something that a user could do with what this device shows. */
  act(random: Random): void {
    const set = (entity: string, entityId: string, fields: Fields) => {
      const clocks = this.copy.get(`${entity} ${entityId}`)?.clocks;
      this.add({ entity, entityId, fields, ...("notes" in fields ? { basedOn: clocks?.notes ?? null } : {}) });
    };
    const list = random.pick(this.of("list")) ?? uuidv7();
    const task = random.pick(this.of("task"));
    const tag = random.pick(this.of("tag"));
    const folder = random.pick(this.of("folder"));
    const column = random.pick(this.of("column", (fields) => fields.listId === list)) ?? null;
    const inTrash = random.pick(this.of("task", (fields) => fields.trashed === true));
    const repeating = random.pick(this.of("task", (fields) => fields.repeat !== null));
    const text = `${this.name}${random.below(1000)}`;
    const anywhere = place(list, this.position(random), null, column);

    const actions: (() => void)[] = [
      () => set("task", uuidv7(), { title: text, ...anywhere }),
      () => set("task", uuidv7(), { title: text, ...anywhere, ...due(DAY, "FREQ=DAILY") }),
      () => set("list", uuidv7(), { name: text, folderId: folder ?? null, position: this.position(random) }),
      () => {
        const id = uuidv7();
        set("tag", id, { name: `tag${random.below(4)}` });
        // Before the device can know whether the tag became another one.
        if (task) set("task", task, { tags: { [id]: true } });
      },
      () => set("column", uuidv7(), { name: text, listId: list, position: this.position(random) }),
      () => set("folder", uuidv7(), { name: text, position: this.position(random) }),
      () => folder && random.chance(0.3) && this.add({ action: "deleteFolder", input: { id: folder } }),
      () => column && random.chance(0.3) && this.add({ action: "deleteColumn", input: { id: column } }),
      () => tag && random.chance(0.3) && this.add({ action: "deleteTag", input: { id: tag } }),
      () => random.chance(0.5) && set("list", list, { trashed: random.chance(0.4) }),
      () => set("list", list, { name: text }),
    ];
    // Rare otherwise, and most queries of the app leave these out.
    if (inTrash) {
      const isCompleted = this.copy.get(`task ${inTrash}`)?.fields.completed === true;
      const flip = () => set("task", inTrash, { completed: !isCompleted });
      actions.push(flip, flip, flip);
    }
    if (task) {
      const fields = this.copy.get(`task ${task}`)?.fields;
      const forTask = [
        () => set("task", task, { title: text }),
        () => set("task", task, { notes: text }),
        () => set("task", task, { completed: random.chance(0.6) }),
        () => set("task", task, { trashed: random.chance(0.5) }),
        () => set("task", task, anywhere),
        () => fields?.parentId === null && set("task", task, due(random.chance(0.5) ? DAY : null)),
        () => fields?.parentId === null && set("task", uuidv7(), { title: text, ...place(list, "a0", task) }),
        () => tag && set("task", task, { tags: { [tag]: random.chance(0.7) } }),
      ];
      actions.push(...forTask, ...forTask);
    }
    if (repeating) {
      const { occurrenceDate } = this.copy.get(`task ${repeating}`)?.fields.repeat as { occurrenceDate: string };
      const act = (action: string, input: Fields) => this.add({ action, input: { id: repeating, ...input } });
      const later = addDays(occurrenceDate, 1 + random.below(4));
      const ofOccurrence = [
        () => act("completeOccurrence", { occurrenceDate }),
        () => act("skipOccurrence", { occurrenceDate: random.chance(0.5) ? occurrenceDate : later }),
        () => act("moveOccurrence", { occurrenceDate: later, ...day(addDays(later, random.below(3))) }),
        () => act("changeLaterOccurrences", { occurrenceDate: later, ...due(later, "FREQ=DAILY;INTERVAL=2"), newTaskId: uuidv7() }),
        () => act("endBeforeOccurrence", { occurrenceDate: later }),
        () => act("undo", { changeId: random.pick([...this.answers.keys()]) ?? uuidv7() }),
      ];
      actions.push(...ofOccurrence, ...ofOccurrence);
    }
    random.pick(actions)?.();
  }

  /** Deleting for good does not wait, so it can happen while others push. */
  async deleteForGood(random: Random): Promise<string | undefined> {
    const trashed = (fields: Fields) => fields.trashed === true;
    const [task, list] = [random.pick(this.of("task", trashed)), random.pick(this.of("list", trashed))];
    if (task) await deleteTaskForGood(this.userId, { id: task });
    if (list && random.chance(0.3)) await deleteListForGood(this.userId, { id: list });
    return task;
  }

  /** Changes a task that this device may still have, although it was deleted for good. */
  changeLate(random: Random, id: string): void {
    const fields = this.copy.get(`task ${id}`)?.fields;
    if (!fields) return;
    this.add({ entity: "task", entityId: id, fields: { title: "Late", ...place(String(fields.listId), this.position(random)) } });
  }

  /** The server gives one answer to a change, however often it gets it. */
  private async deliver(changes: Change[]): Promise<PushResult[]> {
    const answer = await pushChanges(this.userId, { userId: this.userId, deviceId: this.name, changes });
    if (!answer.ok) throw new Error(answer.error);
    for (const result of answer.results) {
      expect(this.answers.get(result.id) ?? result).toEqual(result);
      this.answers.set(result.id, result);
    }
    return answer.results;
  }

  async push(network: Random | null): Promise<void> {
    const batch = this.waiting.slice(0, 10);
    if (batch.length === 0) return;
    if (network?.chance(0.2)) {
      this.late.push(batch);
      return;
    }
    await this.deliver(batch);
    if (network?.chance(0.2)) return; // The answer is lost, so the device sends the same again.
    this.waiting = this.waiting.slice(batch.length);
    if (network?.chance(0.2)) this.late.push(batch);
  }

  async deliverLate(random: Random): Promise<void> {
    const batch = random.pick(this.late);
    if (batch) await this.deliver(batch);
  }

  async pull(network: Random | null): Promise<boolean> {
    const answer = await pullChanges(this.userId, { since: this.cursor, forUser: this.userId });
    if (!answer.ok) throw new Error(answer.error);
    if (network?.chance(0.2)) return true;
    takeOver(this.copy, answer.rows);
    this.cursor = answer.cursor;
    for (const row of answer.rows) {
      if ("clocks" in row) this.latest = Object.values(row.clocks).reduce<string | null>(laterHlc, this.latest);
    }
    return answer.hasMore;
  }

  async finish(): Promise<void> {
    while (this.waiting.length > 0) await this.push(null);
    while (this.late.length > 0) await this.deliver(this.late.pop() ?? []);
  }
}

const sorted = (copy: Copy) => [...copy].sort(([left], [right]) => (left < right ? -1 : 1));

/** What must be true of every copy, whatever happened. */
function checkWhole(copy: Copy): void {
  const get = (entity: string, id: unknown) => copy.get(`${entity} ${String(id)}`)?.fields;
  for (const [key, { fields }] of copy) {
    if (key.startsWith("list ") && fields.folderId) expect(get("folder", fields.folderId)).toBeDefined();
    if (!key.startsWith("task ")) continue;
    const list = get("list", fields.listId);
    expect(list).toBeDefined();
    if (!fields.trashed) expect(list?.trashed).toBe(false);
    if (fields.columnId) expect(get("column", fields.columnId)?.listId).toBe(fields.listId);
    for (const tagId of Object.keys(fields.tags as object)) expect(get("tag", tagId)).toBeDefined();
    if (fields.parentId) {
      const parent = get("task", fields.parentId);
      expect(parent).toMatchObject({ listId: fields.listId, parentId: null });
      if (!fields.trashed) expect(parent?.trashed).toBe(false);
    }
    if (fields.repeat) expect(fields).toMatchObject({ completed: false, parentId: null });
  }
}

/** What has the clock of a change also has its value. Otherwise the change was lost, and an earlier one could not bring it back. */
function checkValues(copy: Copy, changes: Change[]): number {
  let count = 0;
  for (const { hlc, entity, entityId, fields } of changes) {
    const row = copy.get(`${String(entity)} ${String(entityId)}`);
    if (!row || !fields) continue;
    for (const name of ["title", "name", "priority", "completed", "trashed"]) {
      if (row.clocks[name] !== hlc || !Object.hasOwn(fields, name)) continue;
      // Restored, and then in a list or a task that went to the trash: it goes along, whatever its own clock says.
      if (name === "trashed" && (fields as Fields).trashed === false && row.fields.trashedWith !== entityId) continue;
      // Occurrences count in the order of arrival: the last one was completed after this change arrived.
      if (name === "completed" && row.fields.completed && row.fields.occurrenceDate) continue;
      expect({ entity, name, value: row.fields[name] }).toEqual({ entity, name, value: (fields as Record<string, unknown>)[name] });
      count++;
    }
  }
  return count;
}

/**
 * The title and the tags that the latest accepted change gave each task. Nothing but such a change may change them. A task that was
 * deleted for good must have stayed away, and all others must be there.
 */
function checkLatest(copy: Copy, changes: Change[], answers: Map<string, PushResult>, gone: Set<string>): void {
  const latest = new Map<string, { hlc: string; value: unknown }>();
  const note = (key: string, hlc: string, value: unknown) => {
    if ((latest.get(key)?.hlc ?? "") < hlc) latest.set(key, { hlc, value });
  };
  const became = new Map<string, string>();
  for (const change of changes) {
    const answer = answers.get(change.id);
    if (answer?.status === "merged") became.set(String(change.entityId), answer.mergedInto);
  }
  for (const { id, hlc, entity, entityId, fields } of changes) {
    if (entity !== "task" || answers.get(id)?.status !== "done") continue;
    const { title, tags = {} } = fields as { title?: string; tags?: Record<string, boolean> };
    if (title !== undefined) note(`${String(entityId)} title`, hlc, title);
    for (const [tag, isOn] of Object.entries(tags)) note(`${String(entityId)} ${became.get(tag) ?? tag}`, hlc, isOn);
  }
  expect(latest.size).toBeGreaterThan(0);
  for (const [key, { value }] of latest) {
    const [id = "", what = ""] = key.split(" ");
    const fields = copy.get(`task ${id}`)?.fields;
    if (gone.has(id)) expect(fields).toBeUndefined();
    else if (what === "title") expect(fields?.title).toBe(value);
    else if (copy.has(`tag ${what}`)) expect(Object.hasOwn(fields?.tags as object, what)).toBe(value);
  }
}

describe("devices that change things at the same time", () => {
  it.each(SEEDS)("all hold the same in the end (seed %i)", async (seed) => {
    const random = randomOf(seed);
    const userId = await newUser();
    const made = new Map<string, Change>();
    const answers = new Map<string, PushResult>();
    const skews = [0, -7 * 60_000, 2 * 60_000];
    const devices = skews.map((skew, index) => new SimulatedDevice(userId, "abc"[index] ?? "", skew, made, answers));
    const gone = new Set<string>();
    let there = new Set<string>();
    const noteGone = async () => {
      const now = new Set((await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.userId, userId))).map((row) => row.id));
      for (const id of there) if (!now.has(id)) gone.add(id);
      there = now;
    };

    for (const device of devices) await device.pull(null);
    for (let step = 0; step < STEPS; step++) {
      const device = random.pick(devices);
      if (!device) continue;
      for (let count = random.below(4); count > 0; count--) device.act(random);
      if (random.chance(0.4)) await device.push(random);
      if (random.chance(0.4)) await device.pull(random);
      if (random.chance(0.15)) await device.deliverLate(random);
      // Two at the same moment.
      if (random.chance(0.15)) {
        await noteGone();
        const [deleted] = await Promise.all([device.deleteForGood(random), ...devices.map((each) => each.push(null))]);
        await noteGone();
        if (deleted) for (const each of devices) each.changeLate(random, deleted);
      }
    }
    for (const device of devices) await device.finish();
    for (const device of devices) while (await device.pull(null));

    const fresh = await copyOf(userId);
    for (const device of devices) expect(sorted(device.copy)).toEqual(sorted(fresh));
    expect(answers.size).toBe(made.size);
    checkWhole(fresh);
    expect(checkValues(fresh, [...made.values()])).toBeGreaterThan(10);
    checkLatest(fresh, [...made.values()], answers, gone);
    // Most of what the devices did must have been possible, or this checks nothing.
    const done = [...answers.values()].filter((answer) => answer.status !== "rejected").length;
    expect(done / answers.size).toBeGreaterThan(0.5);
  });
});
