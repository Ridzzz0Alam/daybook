import type { ActionSwitch } from "../../actions/action-switch";
import type { TaskStore } from "../../tasks/store/task-store";

const STEP_MS = 25;

const pause = () => new Promise((next) => setTimeout(next, STEP_MS));

/** Saves what is still being typed: fields do that when they lose the focus. False if there is text left that could not be saved. */
export async function settle({ store, actionSwitch }: { store: TaskStore; actionSwitch: ActionSwitch }, longestMs = 5_000): Promise<boolean> {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  const start = performance.now();
  // Changes go one at a time, with a moment between them in which nothing runs.
  for (let quiet = 0; quiet < 2 && performance.now() - start < longestMs; ) {
    await pause();
    quiet = actionSwitch.isIdle ? quiet + 1 : 0;
  }
  return actionSwitch.isIdle && store.drafts.size === 0;
}
