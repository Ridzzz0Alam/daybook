import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { countLostMoves, startAgain } from "@/modules/tasks/domain/change-repeats";
import { findOccurrence, ruleSchema, seriesOf, startOfRepeat } from "@/modules/tasks/domain/repeats";
import { datesIn, hasDates, NO_DATES, sameDates, type TaskDates } from "@/modules/tasks/domain/schedule";
import type * as taskActions from "../../tasks/actions/actions";
import type * as repeatActions from "../../tasks/actions/repeat-actions";
import type { SaveResult } from "../../tasks/actions/save-result";
import type * as trashActions from "../../trash/actions";
import type { StoredTask } from "../../tasks/store/task-state";
import { guessedCopy } from "../predict/occurrences";
import { datesOf, repeatIn, type TaskFields, toJson } from "../predict/task-fields";
import type { Copy } from "./copy";

const SAVED: SaveResult = { status: "saved" };
const INVALID: SaveResult = { status: "invalid" };
const NOT_FOUND: SaveResult = { status: "not_found" };
const OUT_OF_DATE: SaveResult = { status: "out_of_date" };

type Trash = Pick<typeof trashActions, "deleteTask" | "deleteList" | "restoreTask" | "restoreList">;

/**
 * The changes to tasks, as the server actions do them. `taskNow` gives a task as the screens have it. What needs a connection is not here
 * (`deleteTaskForGood` and the like).
 */
export function taskActionsOn(
  copy: Copy,
  taskNow: (id: string) => StoredTask | undefined,
  timeZone: () => string,
): typeof taskActions & typeof repeatActions & Trash & { canUndo: (changeId: string) => boolean } {
  /** What to do for an "Undo", by the id that the page gave the change. Only this page can offer it. */
  const undos = new Map<string, () => Promise<SaveResult>>();

  async function edit(id: string, fields: Partial<TaskFields> | { tags: Record<string, boolean> }, basedOn?: string | null): Promise<SaveResult> {
    if (!copy.task(id)) return NOT_FOUND;
    return (await copy.change("task", id, fields, basedOn)) ? SAVED : INVALID;
  }

  /** All dates and the rule go together. */
  const setDates = (id: string, dates: TaskDates, rule: string | null) => edit(id, { ...toJson(dates), rule });

  /** For what repeats, an action with the date that it was meant for. `madeId` is for one that makes a task. */
  async function act(action: string, input: { id: string; occurrenceDate: string }, madeId?: (change: string) => string | undefined) {
    const { id } = input;
    if (!copy.task(id)) return { result: NOT_FOUND };
    const change = await copy.act(action, input);
    if (!change) return { result: OUT_OF_DATE };
    const made = madeId?.(change);
    return { change, result: { status: "saved", task: taskNow(id), made: (made && taskNow(made)) || null } satisfies SaveResult };
  }

  async function moveToTrash(entity: "task" | "list", id: string): Promise<SaveResult> {
    if (!copy.rows.has(`${entity} ${id}`)) return NOT_FOUND;
    return !copy.find(entity, id) || (await copy.change(entity, id, { trashed: true })) ? SAVED : INVALID;
  }

  const undoing = (id: string, change: string) => async () => {
    if (!copy.task(id)) return NOT_FOUND;
    return (await copy.act("undo", { id, changeId: change })) ? SAVED : OUT_OF_DATE;
  };

  const passing = (action: string) => async ({ id, occurrenceDate, changeId }: { id: string; occurrenceDate: string; changeId: string }) => {
    const madeId = (change: string) => (action === "completeOccurrence" ? guessedCopy(change) : undefined);
    const { change, result } = await act(action, { id, occurrenceDate }, madeId);
    if (change) undos.set(changeId, undoing(id, change));
    return result;
  };

  const inList = (listId: string) => (fields: Record<string, unknown>) => fields.listId === listId && fields.parentId === null;

  return {
    canUndo: (changeId) => undos.has(changeId),
    async addTask({ id, listId, title, columnId = null, place = "start", typed, rule, ...rest }) {
      if (copy.task(id)) return SAVED;
      if (!copy.find("list", listId) || (columnId && copy.find("column", columnId)?.fields.listId !== listId)) return NOT_FOUND;
      const given = { ...NO_DATES, ...datesIn({ ...NO_DATES, ...rest }) };
      const parsed = rule === undefined ? null : ruleSchema.safeParse(rule).data;
      const start = parsed && startOfRepeat(parsed, given);
      if (rule !== undefined && !start) return INVALID;
      const dates = start ? start.dates : given;
      const position = copy.place("task", inList(listId), { place });
      const fields = { title, listId, parentId: null, columnId, position, ...toJson(dates), rule: rule ?? null };
      if (!(await copy.change("task", id, fields))) return INVALID;
      if (typed) {
        undos.set(typed.changeId, async () => {
          const now = copy.task(id);
          if (!now) return NOT_FOUND;
          if (now.title !== title.trim() || !sameDates(datesOf(now), dates) || now.completed) return OUT_OF_DATE;
          return (await copy.change("task", id, { title: typed.title, ...toJson(NO_DATES), rule: null })) ? SAVED : INVALID;
        });
      }
      return SAVED;
    },
    async addSubtask({ id, parentId, title }) {
      if (copy.task(id)) return SAVED;
      const parent = copy.task(parentId);
      if (!parent || parent.parentId) return NOT_FOUND;
      const position = copy.place("task", (fields) => fields.parentId === parentId, { place: "end" });
      const place = { listId: parent.listId, parentId, columnId: null, position };
      return (await copy.change("task", id, { title, ...place })) ? SAVED : INVALID;
    },
    // Without `basedOn`, the user has the notes that are here now.
    changeTask: ({ id, basedOn = copy.find("task", id)?.clocks.notes ?? null, ...fields }) => edit(id, fields, basedOn),
    async changeTaskDates({ id, rule, ...rest }) {
      const task = copy.task(id);
      if (!task || task.parentId) return NOT_FOUND;
      const parsed = rule === undefined ? null : ruleSchema.safeParse(rule).data;
      const start = parsed && startOfRepeat(parsed, rest);
      if (rule !== undefined && !start) return INVALID;
      // Its dates follow from the rule, and a completed task does not repeat.
      if (task.rule !== null || (start && task.completed)) return OUT_OF_DATE;
      return setDates(id, start ? start.dates : rest, rule ?? null);
    },
    async removeTaskDates({ id, changeId }) {
      const task = copy.task(id);
      if (!task || task.parentId) return NOT_FOUND;
      const dates = datesOf(task);
      if (!hasDates(dates)) return SAVED;
      const stored = repeatIn(task);
      const from = stored && { originalDate: stored.occurrenceDate, dates };
      // The rule begins again at its current date, with as many times as were left. Later dates that were moved are as the rule says again.
      const again = stored && from && startAgain(stored, { from, dates, rule: null, completed: [] }, timeZone());
      const result = await setDates(id, NO_DATES, null);
      if (result.status !== "saved") return result;
      undos.set(changeId, async () => {
        const now = copy.task(id);
        if (!now) return NOT_FOUND;
        if (hasDates(datesOf(now)) || now.listId !== task.listId || now.completed !== task.completed) return OUT_OF_DATE;
        return setDates(id, again?.dates ?? dates, again?.repeat.rule ?? null);
      });
      return SAVED;
    },
    async undoTaskDates({ changeId }) {
      const result = (await undos.get(changeId)?.()) ?? OUT_OF_DATE;
      return result;
    },
    async markCompleted({ id }) {
      const task = copy.task(id);
      if (task?.completed) return SAVED;
      return task?.rule ? INVALID : edit(id, { completed: true });
    },
    markOpen: async ({ id }) => (copy.task(id)?.completed === false ? SAVED : edit(id, { completed: false })),
    async changeTaskPlace({ id, target, columnId }) {
      const task = copy.task(id);
      if (!task) return NOT_FOUND;
      const { listId, parentId } = task;
      if (columnId && (parentId || copy.find("column", columnId)?.fields.listId !== listId)) return NOT_FOUND;
      const belongs = parentId ? (fields: Record<string, unknown>) => fields.parentId === parentId : inList(listId);
      const position = target ? copy.place("task", belongs, target, id) : task.position;
      if (position === undefined) return NOT_FOUND;
      return edit(id, { listId, parentId, columnId: columnId === undefined ? task.columnId : columnId, position });
    },
    async changeTaskList({ id, listId }) {
      const task = copy.task(id);
      if (!task || task.parentId || !copy.find("list", listId)) return NOT_FOUND;
      if (task.listId === listId) return SAVED;
      return edit(id, { listId, parentId: null, columnId: null, position: copy.place("task", inList(listId), { place: "start" }) });
    },
    putTagOnTask: async ({ id, tagId }) => (copy.find("tag", tagId) ? edit(id, { tags: { [tagId]: true } }) : NOT_FOUND),
    takeTagOffTask: ({ id, tagId }) => edit(id, { tags: { [tagId]: false } }),

    completeTaskOccurrence: passing("completeOccurrence"),
    skipTaskOccurrence: passing("skipOccurrence"),
    endTaskRepeatBefore: passing("endBeforeOccurrence"),
    async startTaskRepeat({ id, rule }) {
      const task = copy.task(id);
      if (!task || task.parentId) return NOT_FOUND;
      const parsed = ruleSchema.safeParse(rule).data;
      const start = parsed && startOfRepeat(parsed, datesOf(task));
      if (!start) return INVALID;
      if (task.completed || (task.rule !== null && task.rule !== writeRule(parsed))) return OUT_OF_DATE;
      const result = task.rule === null ? await setDates(id, start.dates, rule) : SAVED;
      return result.status === "saved" ? { ...result, task: taskNow(id) } : result;
    },
    moveTaskOccurrence: async ({ id, occurrenceDate, ...dates }) =>
      (await act("moveOccurrence", { id, occurrenceDate, ...toJson(datesIn(dates)) })).result,
    async countMovedDates({ id, occurrenceDate }) {
      const task = copy.task(id);
      const stored = task && repeatIn(task);
      const from = stored && findOccurrence(seriesOf(stored), occurrenceDate);
      return from && typeof from === "object" ? { status: "counted", count: countLostMoves(stored, from, timeZone()) } : { status: "failed" };
    },
    async changeTaskRepeat({ id, occurrenceDate, rule, newTaskId, ...dates }) {
      const input = { id, occurrenceDate, ...toJson(datesIn(dates)), rule: rule ?? null, ...(newTaskId && { newTaskId }) };
      return (await act("changeLaterOccurrences", input, () => newTaskId)).result;
    },
    async stopTaskRepeat({ id }) {
      const task = copy.task(id);
      if (!task || task.parentId) return NOT_FOUND;
      return task.rule === null ? SAVED : setDates(id, datesOf(task), null);
    },

    deleteTask: ({ id }) => moveToTrash("task", id),
    deleteList: ({ id }) => moveToTrash("list", id),
    async restoreTask({ id }) {
      if (!copy.rows.has(`task ${id}`)) return NOT_FOUND;
      if (!copy.task(id) && !(await copy.change("task", id, { trashed: false }))) return INVALID;
      return { status: "saved", task: taskNow(id) };
    },
    async restoreList({ id }) {
      if (!copy.rows.has(`list ${id}`)) return NOT_FOUND;
      return copy.find("list", id) || (await copy.change("list", id, { trashed: false })) ? SAVED : INVALID;
    },
  };
}
