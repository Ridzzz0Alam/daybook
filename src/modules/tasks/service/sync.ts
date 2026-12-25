import { z } from "zod";
import type { Db } from "@/lib/db/client";
import { positionKeySchema } from "@/lib/db/position-key";
import { ensureInbox, getListState, hasColumn } from "@/modules/lists/service/in-transaction";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { tagClock } from "@/modules/sync/domain/merge";
import { type FieldChange, refuse, type Refused, type SyncedStore } from "@/modules/sync/domain/store";
import { holdTag } from "@/modules/tags/service/in-transaction";
import { updateCompleted } from "../db/copy-queries";
import { findTaskPosition, insertTask, reopenTaskRow, updateSubtasksList } from "../db/queries";
import { deleteRepeat, findRepeat, findRepeatsOf, saveRepeat } from "../db/repeat-queries";
import { deleteUndo, updateDates } from "../db/schedule-queries";
import {
  completeSubtasksAt,
  findSyncedTask,
  lockTaskClocks,
  readTasks,
  updateSyncedTask,
} from "../db/sync-queries";
import { deleteTaskTag, insertTaskTag } from "../db/tag-queries";
import { newRepeat, ruleSchema, startOfRepeat } from "../domain/repeats";
import { dateFields, hasDates, instantSchema, refuseWrongDates, sameDates } from "../domain/schedule";
import { notesSchema, prioritySchema, titleSchema } from "../domain/tasks";

/*
 * Tasks for sync. Unlike the services for the screen, this also changes what is in the trash, and takes the position from the device
 * (ADR 0003). The trash itself is up to the caller, because it also has to do with lists.
 */

const taskSchema = z
  .strictObject({
    title: titleSchema,
    notes: notesSchema,
    priority: prioritySchema,
    completed: z.boolean(),
    dueDate: z.string().nullable(),
    dueAt: instantSchema.nullable(),
    startDate: z.string().nullable(),
    startAt: instantSchema.nullable(),
    timeZone: z.string().nullable(),
    rule: ruleSchema.nullable(),
    listId: z.uuidv7(),
    parentId: z.uuidv7().nullable(),
    columnId: z.uuidv7().nullable(),
    position: positionKeySchema,
    trashed: z.boolean(),
  })
  .partial();

const datesSchema = z
  .object({ ...dateFields, rule: z.custom<z.infer<typeof ruleSchema>>().nullable() })
  .superRefine(refuseWrongDates);

type TaskFields = z.infer<typeof taskSchema>;

/** The fields as `parse` left them. The rule is an object by now, so they are not parsed again. */
const fieldsOf = (change: FieldChange) => change.fields as TaskFields;

function parse({ tags, ...fields }: Record<string, unknown>) {
  const parsed = taskSchema.safeParse(fields);
  if (!parsed.success) return null;
  if ("dueDate" in parsed.data && !datesSchema.safeParse(parsed.data).success) return null;
  if (tags === undefined) return parsed.data;
  const parsedTags = z.record(z.uuidv7(), z.boolean()).safeParse(tags);
  return parsedTags.success ? { ...parsed.data, tags: parsedTags.data } : null;
}

type Current = { listId: string; isTrashed: boolean };

/**
 * Where a task goes that has no parent. If its list is gone, or in the trash without the task, that is the top of the Inbox. If the
 * column is gone, it is none.
 */
async function resolvePlace(tx: Db, userId: string, id: string, fields: TaskFields, current?: Current) {
  const { listId = "", columnId = null, position = "" } = fields;
  const list = await getListState(tx, userId, listId);
  if (list && (!list.isTrashed || current?.isTrashed)) {
    return { listId, position, columnId: columnId && (await hasColumn(tx, userId, listId, columnId)) ? columnId : null };
  }
  const inboxId = await ensureInbox(tx, userId);
  const first = await findTaskPosition(tx, userId, { listId: inboxId, parentId: null }, { place: "start" }, id);
  if (!first) throw new Error("The start of a list always has a position");
  return { listId: inboxId, position: first, columnId: null };
}

async function create(tx: Db, userId: string, change: FieldChange): Promise<{ ok: true } | Refused> {
  const { id, clocks } = change;
  const fields = fieldsOf(change);
  const { title = "", parentId = null, position = "" } = fields;
  const parent = parentId ? await findSyncedTask(tx, userId, parentId) : undefined;
  if (parentId && !parent) return refuse("gone");
  if (parent?.parentId) return refuse("invalid");

  const place = parent
    ? { listId: parent.listId, position, columnId: null }
    : await resolvePlace(tx, userId, id, fields);
  if (!(await insertTask(tx, userId, { ...place, id, title, parentId }))) return refuse("not_found");
  await updateSyncedTask(tx, userId, id, { fieldClocks: clocks });
  const result = await updateRest(tx, userId, change, { isSubtask: parentId !== null, isCompleted: false });
  // A new subtask of something in the trash goes there with it.
  if (parent?.deletedAt) await updateSyncedTask(tx, userId, id, { deletedAt: parent.deletedAt, deletionId: parent.deletionId });
  return result;
}

async function update(tx: Db, userId: string, change: FieldChange): Promise<{ ok: true } | Refused> {
  const { id, clocks } = change;
  const fields = fieldsOf(change);
  const task = await findSyncedTask(tx, userId, id);
  if (!task) return refuse(null);
  const { title } = fields;
  await updateSyncedTask(tx, userId, id, { title, fieldClocks: clocks });

  if (fields.position !== undefined && task.parentId) {
    await updateSyncedTask(tx, userId, id, { position: fields.position });
  } else if (fields.position !== undefined) {
    const place = await resolvePlace(tx, userId, id, fields, { listId: task.listId, isTrashed: task.deletedAt !== null });
    await updateSyncedTask(tx, userId, id, place);
    if (place.listId !== task.listId) await updateSubtasksList(tx, userId, id, place.listId);
  }
  return updateRest(tx, userId, change, { isSubtask: task.parentId !== null, isCompleted: task.completedAt !== null });
}

/** Everything that is the same for a new task and an existing one. */
async function updateRest(
  tx: Db,
  userId: string,
  change: FieldChange,
  { isSubtask, isCompleted }: { isSubtask: boolean; isCompleted: boolean },
): Promise<{ ok: true } | Refused> {
  const { id, tags } = change;
  const fields = fieldsOf(change);
  const { notes, priority, completed } = fields;
  if (notes !== undefined || priority !== undefined) await updateSyncedTask(tx, userId, id, { notes, priority });

  // Reopened before the dates and completed after them, because a completed task cannot repeat.
  if (completed === false && isCompleted) await reopen(tx, userId, id);
  if (fields.dueDate !== undefined) {
    const isDone = completed ?? isCompleted;
    const result = await changeDates(tx, userId, id, isDone ? { ...fields, rule: null } : fields, isSubtask);
    if (!result.ok) return result;
  }
  if (completed && !isCompleted) {
    if (await findRepeat(tx, userId, id)) return refuse("out_of_date");
    await updateSyncedTask(tx, userId, id, { completedAt: change.at });
    await completeSubtasksAt(tx, userId, id, change);
  }

  const clocks = { ...change.clocks };
  for (const [tagId, isOn] of Object.entries(tags)) {
    if (!isOn) await deleteTaskTag(tx, userId, id, tagId);
    else if (await holdTag(tx, userId, tagId)) await insertTaskTag(tx, userId, id, tagId);
    else delete clocks[tagClock(tagId)];
  }
  // A tag that is not there leaves no clock either.
  if (Object.keys(clocks).length < Object.keys(change.clocks).length) await updateSyncedTask(tx, userId, id, { fieldClocks: clocks });
  return { ok: true };
}

async function reopen(tx: Db, userId: string, id: string): Promise<void> {
  await reopenTaskRow(tx, userId, id);
  await updateCompleted(tx, userId, id, null);
}

async function changeDates(
  tx: Db,
  userId: string,
  id: string,
  { rule, ...fields }: TaskFields,
  isSubtask: boolean,
): Promise<{ ok: true } | Refused> {
  const dates = z.object(dateFields).parse(fields);
  if (isSubtask && (hasDates(dates) || rule)) return refuse("invalid");
  const existing = await findRepeat(tx, userId, id);
  if (rule) {
    const start = startOfRepeat(rule, dates);
    // The device moves the date to the first one that fits before it sends it.
    if (!start || !sameDates(start.dates, dates)) return refuse("invalid");
    if (existing?.rule === writeRule(rule) && existing.startsOn === start.startsOn && existing.occurrenceDate === start.startsOn) {
      return { ok: true };
    }
    await saveRepeat(tx, userId, id, newRepeat(rule, start), dates);
  } else {
    await updateDates(tx, userId, id, dates, existing ? null : undefined);
    if (existing) await deleteRepeat(tx, userId, id);
  }
  await deleteUndo(tx, userId, id);
  return { ok: true };
}

export const taskStore: SyncedStore = {
  parse,
  required: ["title", "position"],
  lock: lockTaskClocks,
  create,
  update,
  async read(db, userId, ids) {
    const [rows, repeats] = await Promise.all([readTasks(db, userId, ids), findRepeatsOf(db, userId, ids)]);
    return new Map(
      rows.map(({ id, clocks, deletionId, ...fields }) => {
        const { rule = null, ...repeat } = repeats.get(id) ?? {};
        const isRepeating = rule !== null;
        const trash = { trashed: fields.deletedAt !== null, trashedWith: deletionId };
        const all = { ...fields, ...trash, completed: fields.completedAt !== null, rule, repeat: isRepeating ? repeat : null };
        return [id, { fields: all, clocks }];
      }),
    );
  },
};

/** The notes of a task, in the trash or not, and their clock. */
export async function getSyncedNotes(
  tx: Db,
  userId: string,
  id: string,
): Promise<{ text: string; hlc: string | null } | undefined> {
  const task = await findSyncedTask(tx, userId, id);
  return task && { text: task.notes, hlc: task.clocks.notes ?? null };
}
