import { IDBFactory } from "fake-indexeddb";
import { generateKeyBetween } from "fractional-indexing";
import { expect } from "vitest";
import type { Change, NewChange } from "@/app/app/sync/device-db";
import { DeviceStore } from "@/app/app/sync/device-store";
import { SyncEngine } from "@/app/app/sync/engine";
import type { SyncServer } from "@/app/app/sync/server";
import { addDays } from "@/lib/dates/local-date";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { Fields } from "@/modules/sync/domain/merge";
import type { SyncedEntity } from "@/modules/sync/domain/protocol";
import { pullChanges } from "@/modules/sync/service/pull";
import { pushChanges, type PushResult } from "@/modules/sync/service/push";
import { deleteListForGood, deleteTaskForGood } from "@/modules/trash/service/trash";
import { type Copy, day, due, place } from "./sync-device";

const DAY = "2027-03-01";

/** Numbers that are the same for the same seed (mulberry32). */
export function randomOf(seed: number) {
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

export type Random = ReturnType<typeof randomOf>;

/**
 * A device with the real code of the browser (`src/app/app/sync/`): its database, its waiting changes and its engine. Only the network between it
 * and the server is made up, and what the user does.
 */
export class SimulatedDevice {
  copy: Copy = new Map();
  /** Requests that the network still has, and can deliver at any time, more than once. */
  private readonly late: { deviceId: string; changes: Change[] }[] = [];
  /** `null`: a perfect one. */
  network: Random | null = null;
  private readonly disk = new IDBFactory();
  /** The ids of everything that the user did here. */
  readonly added = new Set<string>();
  private drafts: NewChange[] = [];
  private store!: DeviceStore;
  private engine!: SyncEngine;

  constructor(
    readonly userId: string,
    /** How wrong the clock of the device is. */
    private readonly skew: number,
    private readonly made: Map<string, Change>,
    private readonly answers: Map<string, PushResult>,
  ) {}

  private now = () => Date.now() + this.skew;

  /** Opens the browser, or closes it and opens it again: only what is on the disk stays. */
  async restart(): Promise<void> {
    this.store?.close();
    globalThis.indexedDB = this.disk;
    this.store = await DeviceStore.open(this.userId, { now: this.now });
    this.engine = new SyncEngine(this.store, this.server, { now: this.now, changed: () => {}, mostChanges: 10 });
    await this.look();
  }

  private readonly server: SyncServer = {
    push: async ({ deviceId, changes }) => {
      if (this.network?.chance(0.2)) {
        // Lost for good, or only late.
        if (this.network.chance(0.5)) this.late.push({ deviceId, changes });
        return { ok: false, error: "unreachable" };
      }
      const results = await this.deliver(deviceId, changes);
      if (this.network?.chance(0.2)) return { ok: false, error: "unreachable" };
      if (this.network?.chance(0.2)) this.late.push({ deviceId, changes });
      return { ok: true, results, serverTime: Date.now() };
    },
    pull: async (since) => {
      const answer = await pullChanges(this.userId, { since, forUser: this.userId });
      if (!answer.ok) throw new Error(answer.error);
      return this.network?.chance(0.2) ? { ok: false, error: "unreachable" } : answer;
    },
  };

  private add = (change: NewChange) => void this.drafts.push(change);

  /** Shows what is on the disk. */
  private async look(): Promise<void> {
    const { blocks } = await this.store.read();
    this.copy = new Map([...blocks.values()].flat().map(({ entity, id, fields, clocks }) => [`${entity} ${id}`, { fields, clocks }]));
  }

  async waiting(): Promise<number> {
    return (await this.store.read()).waiting.length;
  }

  /** Sends and receives, as far as the network lets it. */
  async sync(): Promise<void> {
    await this.engine.run();
    await this.look();
  }

  private of(entity: string, isRight: (fields: Fields) => boolean = () => true): string[] {
    return [...this.copy].flatMap(([key, row]) => (key.startsWith(`${entity} `) && isRight(row.fields) ? [key.slice(entity.length + 1)] : []));
  }

  private position = (random: Random) => generateKeyBetween(random.pick(["a0", "a1", "a2", "a3"]) ?? null, null);

  /** Does something that a user could do with what this device shows. */
  async act(random: Random): Promise<void> {
    const set = (entity: SyncedEntity, entityId: string, fields: Fields) => {
      const clocks = this.copy.get(`${entity} ${entityId}`)?.clocks;
      this.add({ entity, entityId, fields, basedOn: "notes" in fields ? (clocks?.notes ?? null) : null });
    };
    const list = random.pick(this.of("list")) ?? uuidv7();
    const task = random.pick(this.of("task"));
    const tag = random.pick(this.of("tag"));
    const folder = random.pick(this.of("folder"));
    const column = random.pick(this.of("column", (fields) => fields.listId === list)) ?? null;
    const inTrash = random.pick(this.of("task", (fields) => fields.trashed === true));
    const repeating = random.pick(this.of("task", (fields) => fields.repeat !== null));
    const text = `text${random.below(100_000)}`;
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
    await this.keep();
  }

  private async keep(): Promise<void> {
    for (const { id } of await this.store.add(this.drafts.splice(0))) this.added.add(id);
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
  async changeLate(random: Random, id: string): Promise<void> {
    const fields = this.copy.get(`task ${id}`)?.fields;
    if (!fields) return;
    this.add({ entity: "task", entityId: id, fields: { title: "Late", ...place(String(fields.listId), this.position(random)) }, basedOn: null });
    await this.keep();
  }

  /** The server gives one answer to a change, however often it gets it. */
  private async deliver(deviceId: string, changes: Change[]): Promise<PushResult[]> {
    for (const change of changes) if (!this.made.has(change.id)) this.made.set(change.id, change);
    const answer = await pushChanges(this.userId, { userId: this.userId, deviceId, changes });
    if (!answer.ok) throw new Error(answer.error);
    for (const result of answer.results) {
      expect(this.answers.get(result.id) ?? result).toEqual(result);
      this.answers.set(result.id, result);
    }
    return answer.results;
  }

  /** Something that was thought lost arrives after all. */
  async deliverLate(random: Random): Promise<void> {
    const request = random.pick(this.late);
    if (request) await this.deliver(request.deviceId, request.changes);
  }

  async finish(): Promise<void> {
    this.network = null;
    await this.sync();
    for (const request of this.late.splice(0)) await this.deliver(request.deviceId, request.changes);
  }
}
