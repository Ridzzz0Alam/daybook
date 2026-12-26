import { parseHlc } from "@/modules/sync/domain/hlc";
import type { ActionPushed } from "@/modules/sync/domain/protocol";
import type { Moment } from "@/modules/sync/domain/store";
import type { Row, Waiting } from "../device-db";
import { Draft } from "./draft";
import { applyFields } from "./fields";
import { applyOccurrenceAction, isOccurrenceAction } from "./occurrences";
import type { Undo } from "./undo";

export type Predicted = {
  /** The copy with the waiting changes on top, by `keyOf`. */
  rows: ReadonlyMap<string, Row>;
  /** By the id of a change: what "Undo" needs, if it can still be undone. Keep it when the change is no longer waiting. */
  undos: ReadonlyMap<string, Undo>;
};

/**
 * What the copy will be once the server has the waiting changes, if nobody else changes anything. It follows the server step by step
 * (`src/modules/sync/service/apply.ts`). A change that the server is going to refuse does nothing here either. `timeZone` is that of the user, which
 * says what "today" is.
 *
 * Not predicted: earlier versions of notes, which only come up if two devices wrote.
 */
export function predict(rows: ReadonlyMap<string, Row>, waiting: readonly Waiting[], timeZone: string): Predicted {
  if (waiting.length === 0) return { rows, undos: new Map() };
  const draft = new Draft(rows);
  for (const { change, undo } of waiting) {
    const clock = parseHlc(change.hlc);
    if (!clock) continue;
    const moment: Moment = { hlc: change.hlc, at: new Date(clock.millis) };
    draft.attempt(() => {
      if ("entity" in change) return applyFields(draft, change, moment);
      if (isOccurrenceAction(change.action)) return applyOccurrenceAction(draft, change, moment, timeZone, undo);
      return applyDeletion(draft, change);
    });
  }
  const undos = [...draft.undos.values()].flatMap((undo): [string, Undo][] => (undo ? [[undo.changeId, undo]] : []));
  return { rows: draft.rows, undos: new Map(undos) };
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
