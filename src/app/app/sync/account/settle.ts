import type { ActionSwitch } from "../../actions/action-switch";
import type { TaskStore } from "../../tasks/store/task-store";

const STEP_MS = 25;

const pause = () => new Promise((next) => setTimeout(next, STEP_MS));

/** `busy`: changes are still on their way. Otherwise the field whose text could not be saved, so that the user can find it. */
export type Unsettled = "busy" | UnsavedText;

export type UnsavedText = { field: "title" | "notes"; task: string };

/** Text in a field that is not saved. If its task is gone, nobody can open that field any more, so it does not count. */
export function unsavedText(store: TaskStore): UnsavedText | null {
  const { tasks } = store.getView();
  for (const key of store.drafts.keys()) {
    const [id = "", field] = key.split(":");
    const task = tasks.get(id);
    if (task) return { field: field === "title" ? "title" : "notes", task: task.title };
  }
  return null;
}

/** Saves what is still being typed: fields do that when they lose the focus. Gives what is left, or nothing. */
export async function settle({ store, actionSwitch }: { store: TaskStore; actionSwitch: ActionSwitch }, longestMs = 5_000): Promise<Unsettled | null> {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  const start = performance.now();
  // Changes go one at a time, with a moment between them in which nothing runs.
  for (let quiet = 0; quiet < 2 && performance.now() - start < longestMs; ) {
    await pause();
    quiet = actionSwitch.isIdle ? quiet + 1 : 0;
  }
  return actionSwitch.isIdle ? unsavedText(store) : "busy";
}
