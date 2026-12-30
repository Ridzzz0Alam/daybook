import type { MoveTarget } from "@/lib/db/ordering";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import type { Priority } from "@/modules/tasks/domain/tasks";
import type { ChangeResult } from "../lists/change-result";
import type { SaveResult } from "../tasks/actions/save-result";

type Id = { id: string };
type Named = { id: string; name: string };
type Change<Input> = (input: Input) => Promise<ChangeResult>;
type Save<Input> = (input: Input) => Promise<SaveResult>;

export type ListActions = {
  addList: Change<Named & { folderId: string | null }>;
  changeListName: Change<Named>;
  changeListPlace: Change<{ id: string; folderId: string | null; target: MoveTarget }>;
  changeListView: Change<{ id: string; view: "list" | "board" }>;
  addColumn: Change<Named & { listId: string }>;
  changeColumnName: Change<Named>;
  changeColumnPlace: Change<{ id: string; target: MoveTarget }>;
  removeColumn: Change<Id>;
  addFolder: Change<Named>;
  changeFolderName: Change<Named>;
  changeFolderPlace: Change<{ id: string; target: MoveTarget }>;
  removeFolder: Change<Id>;
};

export type TagActions = { addTag: Change<Named>; changeTagName: Change<Named>; removeTag: Change<Id> };

/** `occurrenceDate` is the original date of the occurrence, and `changeId` is for `undoTaskDates`. */
type OccurrenceInput = { id: string; occurrenceDate: string; changeId: string };

/** Everywhere, `rule` is RFC 5545 text. */
export type TaskActions = {
  /** `typed` is the title with the words for the date in it. Its `changeId` lets `undoTaskDates` put that back. */
  addTask: Save<
    {
      id: string;
      listId: string;
      title: string;
      columnId?: string | null;
      place?: "start" | "end";
      typed?: { changeId: string; title: string };
      rule?: string;
    } & Partial<TaskDates>
  >;
  addSubtask: Save<{ id: string; parentId: string; title: string }>;
  /** `basedOn`: the clock of the notes that the user had. */
  changeTask: Save<{ id: string; title?: string; notes?: string; priority?: Priority; basedOn?: string | null }>;
  /** Gives a task these dates in place of all it had. With `rule`, it repeats from then on. */
  changeTaskDates: Save<{ id: string; rule?: string } & TaskDates>;
  removeTaskDates: Save<{ id: string; changeId: string }>;
  /** Undoes what had the same `changeId`: a removal, a completed or skipped occurrence, or the typed date of a new task, which becomes text. */
  undoTaskDates: Save<{ id: string; changeId: string }>;
  markCompleted: Save<Id>;
  markOpen: Save<Id>;
  changeTaskPlace: Save<{ id: string; target?: MoveTarget; columnId?: string | null }>;
  changeTaskList: Save<{ id: string; listId: string }>;
  putTagOnTask: Save<{ id: string; tagId: string }>;
  takeTagOffTask: Save<{ id: string; tagId: string }>;

  completeTaskOccurrence: Save<OccurrenceInput>;
  skipTaskOccurrence: Save<OccurrenceInput>;
  startTaskRepeat: Save<{ id: string; rule: string }>;
  /** Changes one occurrence, and leaves the others and the rule alone. */
  moveTaskOccurrence: Save<{ id: string; occurrenceDate: string } & TaskDates>;
  /** Ends the rule before a later occurrence. */
  endTaskRepeatBefore: Save<OccurrenceInput>;
  /** How many dates that the user moved would be lost if this occurrence and all later ones change. */
  countMovedDates: (
    input: Pick<OccurrenceInput, "id" | "occurrenceDate">,
  ) => Promise<{ status: "counted"; count: number } | { status: "failed" }>;
  /** Changes one occurrence and all later ones. From a later one, they become a task of their own with the id `newTaskId`. Without a `rule`, it stays as it is. */
  changeTaskRepeat: Save<{ id: string; occurrenceDate: string; rule?: string; newTaskId?: string } & TaskDates>;
  stopTaskRepeat: Save<Id>;

  deleteTask: Save<Id>;
  deleteList: Save<Id>;
  restoreTask: Save<Id>;
  restoreList: Save<Id>;
};

/** What only the server can do. */
export type ServerActions = { deleteTaskForGood: Save<Id>; deleteListForGood: Save<Id>; emptyTrash: () => Promise<SaveResult> };

/** Everything that the screens can change, except the settings. */
export type Actions = ListActions & TagActions & TaskActions & ServerActions;
