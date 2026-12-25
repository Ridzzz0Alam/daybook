import { generateKeyBetween } from "fractional-indexing";
import { afterAll, describe, expect, it, vi } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import { type Change, type Copy, copyOf, due, place, takeOver } from "@/test/sync-device";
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
    private readonly answers: Map<string, PushResult>,
  ) {}

  private add(change: Record<string, unknown>): void {
    this.latest = nextHlc(this.latest, Date.now() + this.skew, this.name);
    this.waiting.push({ id: uuidv7(), hlc: this.latest, ...change });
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
    const repeating = random.pick(this.of("task", (fields) => fields.repeat !== null));
    const text = `${this.name}${random.below(1000)}`;
    const anywhere = place(list, this.position(random), null, column);

    const actions: (() => void)[] = [
      () => set("task", uuidv7(), { title: text, ...anywhere }),
      () => set("task", uuidv7(), { title: text, ...anywhere, ...due(DAY, "FREQ=DAILY") }),
      () => set("list", uuidv7(), { name: text, folderId: folder ?? null, position: this.position(random) }),
      () => set("tag", uuidv7(), { name: `tag${random.below(4)}` }),
      () => set("column", uuidv7(), { name: text, listId: list, position: this.position(random) }),
      () => set("folder", uuidv7(), { name: text, position: this.position(random) }),
      () => folder && random.chance(0.3) && this.add({ action: "deleteFolder", input: { id: folder } }),
      () => column && random.chance(0.3) && this.add({ action: "deleteColumn", input: { id: column } }),
      () => tag && random.chance(0.3) && this.add({ action: "deleteTag", input: { id: tag } }),
      () => random.chance(0.5) && set("list", list, { trashed: random.chance(0.4) }),
      () => set("list", list, { name: text }),
    ];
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
      const { rule: _rule, ...dates } = due(addDays(later, random.below(3)));
      const ofOccurrence = [
        () => act("completeOccurrence", { occurrenceDate }),
        () => act("skipOccurrence", { occurrenceDate: random.chance(0.5) ? occurrenceDate : later }),
        () => act("moveOccurrence", { occurrenceDate: later, ...dates }),
        () => act("changeLaterOccurrences", { occurrenceDate: later, ...due(later, "FREQ=DAILY;INTERVAL=2"), newTaskId: uuidv7() }),
        () => act("endBeforeOccurrence", { occurrenceDate: later }),
        () => act("undo", { changeId: random.pick([...this.answers.keys()]) ?? uuidv7() }),
      ];
      actions.push(...ofOccurrence, ...ofOccurrence);
    }
    random.pick(actions)?.();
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

/** The title that the latest accepted change gave each task. Nothing but a change of its title may change it. */
function checkTitles(copy: Copy, changes: Change[], answers: Map<string, PushResult>): void {
  const latest = new Map<string, Change>();
  for (const change of changes) {
    const { title } = (change.fields ?? {}) as Fields;
    if (change.entity !== "task" || title === undefined || answers.get(change.id)?.status !== "done") continue;
    const known = latest.get(String(change.entityId));
    if (!known || known.hlc < change.hlc) latest.set(String(change.entityId), change);
  }
  expect(latest.size).toBeGreaterThan(0);
  for (const [id, change] of latest) expect(copy.get(`task ${id}`)?.fields.title).toBe((change.fields as Fields).title);
}

describe("devices that change things at the same time", () => {
  it.each(SEEDS)("all hold the same in the end (seed %i)", async (seed) => {
    const random = randomOf(seed);
    const userId = await newUser();
    const answers = new Map<string, PushResult>();
    const skews = [0, -7 * 60_000, 2 * 60_000];
    const devices = skews.map((skew, index) => new SimulatedDevice(userId, "abc"[index] ?? "", skew, answers));
    const made = new Map<string, Change>();

    for (const device of devices) await device.pull(null);
    for (let step = 0; step < STEPS; step++) {
      const device = random.pick(devices);
      if (!device) continue;
      for (let count = random.below(4); count > 0; count--) device.act(random);
      for (const change of device.waiting) made.set(change.id, change);
      if (random.chance(0.4)) await device.push(random);
      if (random.chance(0.4)) await device.pull(random);
      if (random.chance(0.15)) await device.deliverLate(random);
      // Two at the same moment.
      if (random.chance(0.15)) await Promise.all(devices.map((each) => each.push(null)));
    }
    for (const device of devices) await device.finish();
    for (const device of devices) while (await device.pull(null));

    const fresh = await copyOf(userId);
    for (const device of devices) expect(sorted(device.copy)).toEqual(sorted(fresh));
    expect(answers.size).toBe(made.size);
    checkWhole(fresh);
    checkTitles(fresh, [...made.values()], answers);
    // Most of what the devices did must have been possible, or this checks nothing.
    const done = [...answers.values()].filter((answer) => answer.status !== "rejected").length;
    expect(done / answers.size).toBeGreaterThan(0.7);
  });
});
