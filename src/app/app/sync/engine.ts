import { MOST_BYTES, MOST_CHANGES } from "@/modules/sync/domain/protocol";
import type { Change, Row } from "./device-db";
import { type DeviceStore, takeOver } from "./device-store";
import type { Failure, SyncServer } from "./server";

/** How it ended: everything is sent and received, or why not. */
export type SyncEnd = "done" | Exclude<Failure, "cursor_expired" | "refused">;

/** What is left for the rest of the request. */
const MOST_CHANGE_BYTES = MOST_BYTES - 10_000;

/** As many of the changes as fit in one request, and always one. */
function fitting(changes: Change[]): Change[] {
  const encoder = new TextEncoder();
  let bytes = 0;
  const end = changes.findIndex((change) => (bytes += encoder.encode(JSON.stringify(change)).length + 1) > MOST_CHANGE_BYTES);
  return end < 0 ? changes : changes.slice(0, Math.max(end, 1));
}

/**
 * Sends what waits, and then gets what is new. It keeps everything in the store, so it can stop at any point and another tab can go on.
 * Only one run at a time should send for a device (`device.ts`). Two would do no harm, but send things twice.
 */
export class SyncEngine {
  /**
   * The download of everything, for a new device or one that was away too long. It is stored only when it is whole, so an old copy stays
   * in use until then. After a lost connection it goes on where it was, as long as the page is open.
   */
  private download: { from: string | null; rows: Map<string, Row>; cursor: string | null } | null = null;

  constructor(
    private readonly store: DeviceStore,
    private readonly server: SyncServer,
    private readonly options: { now: () => number; changed: () => void; mostChanges?: number },
  ) {}

  async run(): Promise<SyncEnd> {
    for (;;) {
      const end = (await this.push()) ?? (await this.pull());
      if (end) return end;
      // Something may have been changed meanwhile.
      if ((await this.store.nextBatch(1)).changes.length === 0) return "done";
    }
  }

  private async push(): Promise<SyncEnd | null> {
    const usual = this.options.mostChanges ?? MOST_CHANGES;
    let most = usual;
    for (;;) {
      const batch = await this.store.nextBatch(most);
      const changes = fitting(batch.changes);
      const [first] = changes;
      if (!first || batch.isClockWrong) return null;
      const answer = await this.server.push({ deviceId: batch.deviceId, changes });
      if (answer.ok) {
        const count = await this.store.saveAnswers(answer.results, { serverTime: answer.serverTime, now: this.options.now() });
        // Another tab may have had the answers before. But if they still wait, asking again would go on for ever.
        if (count === 0 && (await this.store.nextBatch(1)).changes[0]?.id === first.id) return "unreachable";
        this.options.changed();
      } else if (answer.error !== "refused") {
        return answer.error === "cursor_expired" ? "unreachable" : answer.error;
      } else if (changes.length > 1) {
        // One of them is wrong. Smaller and smaller requests find out which.
        most = Math.ceil(changes.length / 2);
      } else {
        await this.store.refuse(first.id, "invalid");
        most = usual;
        this.options.changed();
      }
    }
  }

  private async pull(): Promise<SyncEnd | null> {
    // They were answered before the last page is asked for, so the copy has them after it.
    const shown = await this.store.answeredIds();
    const from = await this.store.cursor();
    if (from === null) this.download ??= { from, rows: new Map(), cursor: null };
    if (this.download && this.download.from !== from) this.download = null;
    let cursor = from;
    for (;;) {
      const { download } = this;
      const answer = await this.server.pull(download ? download.cursor : cursor);
      if (!answer.ok) {
        if (answer.error === "refused") return "unreachable";
        if (answer.error !== "cursor_expired") return answer.error;
        this.download = { from: cursor, rows: new Map(), cursor: null };
        continue;
      }
      const times = { serverTime: answer.serverTime, now: this.options.now() };
      const isLast = !answer.hasMore;
      if (download) {
        takeOver(download.rows, answer.rows);
        download.cursor = answer.cursor;
        if (!isLast) continue;
        this.download = null;
        const rows = [...download.rows.values()];
        await this.store.savePulled(download.from, { rows, cursor: answer.cursor, everything: true, shown }, times);
        this.options.changed();
        return null;
      }
      const isStored = await this.store.savePulled(cursor, { ...answer, everything: false, shown: isLast ? shown : null }, times);
      this.options.changed();
      // If another tab stored something meanwhile, it also gets the rest.
      if (isLast || !isStored) return null;
      cursor = answer.cursor;
    }
  }
}
