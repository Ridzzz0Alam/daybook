import { parseHlc } from "@/modules/sync/domain/hlc";
import type { ActionPushed } from "@/modules/sync/domain/protocol";
import type { Moment } from "@/modules/sync/domain/store";
import type { Row, Waiting } from "../device-db";
import { Draft } from "./draft";
import { applyFields } from "./fields";
import { applyOccurrenceAction, isOccurrenceAction } from "./occurrences";
import type { Undos } from "./undo";

export type Predicted = {
  /** The copy with the waiting changes on top, by `keyOf`. */
  rows: ReadonlyMap<string, Row>;
  /**
   * What "Undo" needs, for the tasks that the waiting changes are about. Keep it when they are no longer waiting, and let later answers replace it, also
   * with `null`.
   */
  undos: Undos;
  /** The ids of the changes that the server is going to refuse. They do nothing here. */
  refused: ReadonlySet<string>;
};

/**
 * What the copy will be once the server has the waiting changes, if nobody else changes anything. It follows the server step by step
 * (`src/modules/sync/service/apply.ts`). A change that the server is going to refuse does nothing here either. `timeZone` is that of the user, which
 * says what "today" is.
 *
 * Not known here, and put right by the next sync: earlier versions of notes; what other devices did, such as deleting something for good or adding a
 * tag with the same name; and the time of the server, which it takes instead of that of a device whose clock is ahead.
 */
export function predict(rows: ReadonlyMap<string, Row>, waiting: readonly Waiting[], timeZone: string): Predicted {
  if (waiting.length === 0) return { rows, undos: new Map(), refused: new Set() };
  const draft = new Draft(rows);
  const refused = new Set<string>();
  for (const { change, undo } of waiting) {
    const clock = parseHlc(change.hlc);
    if (!clock) continue;
    const moment: Moment = { hlc: change.hlc, at: new Date(clock.millis) };
    const isDone = draft.attempt(() => {
      if ("entity" in change) return applyFields(draft, change, moment);
      if (isOccurrenceAction(change.action)) return applyOccurrenceAction(draft, change, moment, timeZone, undo);
      return applyDeletion(draft, change);
    });
    if (!isDone) refused.add(change.id);
  }
  return { rows: draft.rows, undos: draft.undos, refused };
}

/** Deleting what other things refer to. */
function applyDeletion(draft: Draft, { action, input }: ActionPushed): boolean {
  const id = String(input.id);
  if (action === "deleteFolder") {
    for (const list of draft.all("list")) if (list.fields.folderId === id) draft.change("list", list.id, { folderId: null });
    draft.remove("folder", id);
  } else if (action === "deleteColumn") {
    for (const task of draft.tasksBy("column", id)) draft.changeTask(task.id, { columnId: null });
    draft.remove("column", id);
  } else if (action === "deleteTag") {
    const tagId = draft.mergedTags.get(id) ?? id;
    for (const row of [...draft.rows.values()]) {
      if (row.entity !== "task" || !Object.hasOwn(row.fields.tags as object, tagId)) continue;
      const tags = { ...(row.fields.tags as Record<string, true>) };
      delete tags[tagId];
      draft.changeTask(row.id, { tags });
    }
    draft.remove("tag", tagId);
  } else return false;
  return true;
}
