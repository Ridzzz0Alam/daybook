import type { OutOfDate, ServiceResult } from "@/lib/service-result";
import type { Actions } from "@/app/app/actions/actions";
import type { ChangeResult } from "@/app/app/lists/change-result";
import type { SaveResult } from "@/app/app/tasks/actions/save-result";
import * as columns from "@/modules/lists/service/columns";
import * as folders from "@/modules/lists/service/folders";
import * as lists from "@/modules/lists/service/lists";
import * as tags from "@/modules/tags/service/tags";
import type { ListedTask } from "@/modules/tasks/domain/tasks";
import { deleteColumn } from "@/modules/tasks/service/board";
import * as later from "@/modules/tasks/service/change-repeats";
import * as repeats from "@/modules/tasks/service/repeats";
import * as schedule from "@/modules/tasks/service/schedule";
import { addTagToTask, removeTagFromTask } from "@/modules/tasks/service/task-tags";
import * as tasks from "@/modules/tasks/service/tasks";
import * as trash from "@/modules/trash/service/trash";

type Service<Input> = (userId: string, input: Input) => Promise<ServiceResult | tags.TagResult>;
type Changed = { position?: string; task?: ListedTask; made?: ListedTask | null };

/**
 * What the services of the server answer to each change that the screens can make. The changes on the device have to do the same
 * (`device-actions.integration.test.ts`).
 */
export function serverActionsOf(userId: string): Actions {
  const change =
    <Input>(run: Service<Input>) =>
    async (input: Input): Promise<ChangeResult> => {
      const result = await run(userId, input);
      return result.ok ? "saved" : result.error;
    };
  const save =
    <Input>(run: (userId: string, input: Input) => Promise<ServiceResult<Changed> | OutOfDate>) =>
    async (input: Input): Promise<SaveResult> => {
      const result = await run(userId, input);
      return result.ok ? { status: "saved", position: result.position, task: result.task, made: result.made } : { status: result.error };
    };
  /** For those whose answer has the new task only for its place. */
  const placed =
    <Input>(run: (userId: string, input: Input) => Promise<ServiceResult<{ task: { position: string } }>>) =>
    async (input: Input): Promise<SaveResult> => {
      const result = await run(userId, input);
      return result.ok ? { status: "saved", position: result.task.position } : { status: result.error };
    };

  return {
    addList: change(lists.createList),
    changeListName: change(lists.renameList),
    changeListPlace: change(lists.moveList),
    changeListView: change(lists.setListView),
    addColumn: change(columns.createColumn),
    changeColumnName: change(columns.renameColumn),
    changeColumnPlace: change(columns.moveColumn),
    removeColumn: change(deleteColumn),
    addFolder: change(folders.createFolder),
    changeFolderName: change(folders.renameFolder),
    changeFolderPlace: change(folders.moveFolder),
    removeFolder: change(folders.deleteFolder),

    addTag: change(tags.createTag),
    changeTagName: change(tags.renameTag),
    removeTag: change(tags.deleteTag),

    addTask: placed(tasks.createTask),
    addSubtask: placed(tasks.createSubtask),
    changeTask: save(tasks.editTask),
    changeTaskDates: save(schedule.setDates),
    removeTaskDates: save(schedule.removeDates),
    undoTaskDates: save(schedule.undoDates),
    markCompleted: save(tasks.completeTask),
    markOpen: save(tasks.reopenTask),
    changeTaskPlace: save(tasks.moveTask),
    changeTaskList: save(tasks.moveTaskToList),
    putTagOnTask: save(addTagToTask),
    takeTagOffTask: save(removeTagFromTask),

    completeTaskOccurrence: save(async (user, input) => {
      const result = await repeats.completeOccurrence(user, input);
      return result.ok ? { ok: true, task: result.task, made: result.copy } : result;
    }),
    skipTaskOccurrence: save(repeats.skipOccurrence),
    startTaskRepeat: save(repeats.startRepeat),
    moveTaskOccurrence: save(later.moveOccurrence),
    endTaskRepeatBefore: save(later.endBeforeOccurrence),
    async countMovedDates(input) {
      const result = await later.countMovedOccurrences(userId, input);
      return result.ok ? { status: "counted", count: result.count } : { status: "failed" };
    },
    changeTaskRepeat: save(async (user, input) => {
      const result = await later.changeLaterOccurrences(user, input);
      return result.ok ? { ok: true, task: result.task, made: result.newTask } : result;
    }),
    stopTaskRepeat: save(repeats.removeRepeat),

    deleteTask: save(trash.deleteTask),
    deleteList: save(trash.deleteList),
    restoreTask: save(trash.restoreTask),
    restoreList: save(trash.restoreList),
    deleteTaskForGood: save(trash.deleteTaskForGood),
    deleteListForGood: save(trash.deleteListForGood),
    emptyTrash: () => save((user) => trash.emptyTrash(user))({}),
  };
}
