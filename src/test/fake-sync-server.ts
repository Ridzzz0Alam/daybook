import type { Change } from "@/app/app/sync/device-db";
import type { Failure, PulledRow, PushResult, SyncServer } from "@/app/app/sync/server";
import { type Hlc, laterHlc, limitHlc } from "@/modules/sync/domain/hlc";
import { mergeFields } from "@/modules/sync/domain/merge";

type Entry = { seq: number; row: PulledRow };

/** A small server for tests of the device: it merges fields, and says what the test tells it to say. */
export class FakeSyncServer implements SyncServer {
  readonly entries = new Map<string, Entry>();
  /** Every request, as the ids of its changes or the cursor. */
  readonly pushed: string[][] = [];
  readonly pulled: (string | null)[] = [];
  readonly answers = new Map<string, PushResult>();
  /** What to answer instead, once for each request. `lost`: it is done, but the device does not hear of it. */
  readonly failures: (Failure | "lost" | null)[] = [];
  /** Answers for changes that this server would accept. */
  readonly results = new Map<string, (id: string) => PushResult>();
  time: () => number = Date.now;
  pageSize = 500;
  /** Runs in the middle of a request. */
  during: () => Promise<void> = async () => {};
  private seq = 0;
  private latest: Hlc | null = null;

  put(row: PulledRow): void {
    const key = `${row.entity} ${row.id}`;
    this.entries.delete(key);
    this.entries.set(key, { seq: ++this.seq, row });
  }

  async push({ changes }: { deviceId: string; changes: Change[] }) {
    this.pushed.push(changes.map((change) => change.id));
    const failure = this.failures.shift() ?? null;
    if (failure && failure !== "lost") return { ok: false as const, error: failure };
    await this.during();
    const results = changes.map((change) => this.answers.get(change.id) ?? this.apply(change));
    if (failure) return { ok: false as const, error: "unreachable" as const };
    return { ok: true as const, results, serverTime: this.time() };
  }

  async pull(since: string | null) {
    this.pulled.push(since);
    const failure = this.failures.shift() ?? null;
    if (failure) return { ok: false as const, error: failure === "lost" ? ("unreachable" as const) : failure };
    await this.during();
    const newer = [...this.entries.values()].filter(({ seq }) => seq > Number(since ?? 0));
    const page = newer.slice(0, this.pageSize);
    const rows = page.map(({ row }) => row);
    return { ok: true as const, rows, cursor: String(page.at(-1)?.seq ?? since ?? 0), hasMore: newer.length > page.length, serverTime: this.time() };
  }

  private apply(change: Change): PushResult {
    const name = "entity" in change ? String(change.fields.title ?? change.fields.name) : change.action;
    const result = this.results.get(name)?.(change.id) ?? { id: change.id, status: "done" as const };
    this.answers.set(change.id, result);
    if (result.status === "done" && "entity" in change) {
      const old = this.entries.get(`${change.entity} ${change.entityId}`)?.row;
      const before = old && "fields" in old ? old : { fields: {}, clocks: {} };
      const hlc = limitHlc(change.hlc, this.latest, this.time());
      this.latest = laterHlc(this.latest, hlc);
      const merged = mergeFields(change.entity, before.clocks, { ...change, hlc });
      if (merged) this.put({ entity: change.entity, id: change.entityId, fields: { ...before.fields, ...merged.fields }, clocks: { ...merged.clocks } });
    }
    return result;
  }
}
