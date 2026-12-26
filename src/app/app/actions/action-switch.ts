import * as listActions from "../lists/actions";
import * as tagActions from "../tags/actions";
import * as taskActions from "../tasks/actions/actions";
import * as repeatActions from "../tasks/actions/repeat-actions";
import * as trashActions from "../trash/actions";

/** Everything that the screens can change, except the settings. */
export type Actions = typeof listActions & typeof tagActions & typeof taskActions & typeof repeatActions & typeof trashActions;

export const serverActions: Actions = { ...listActions, ...tagActions, ...taskActions, ...repeatActions, ...trashActions };

/**
 * Where changes go: to the server or, once the screens show the copy on the device, to that. A change that waited for its turn meanwhile
 * goes where the ones after it go.
 */
export class ActionSwitch {
  private target: Actions;
  private running = 0;
  private startedCount = 0;
  private answeredCount = 0;
  /** The same object all the time. */
  readonly actions: Actions;

  constructor(server: Actions = serverActions) {
    this.target = server;
    const names = Object.keys(server) as (keyof Actions)[];
    this.actions = Object.fromEntries(names.map((name) => [name, (input: never) => this.run(name, input)])) as Actions;
  }

  /** How many changes were made so far. */
  get started(): number {
    return this.startedCount;
  }

  /** How many of them got an answer. The user was told of the others that they were not saved. */
  get answered(): number {
    return this.answeredCount;
  }

  get isIdle(): boolean {
    return this.running === 0;
  }

  goTo(target: Actions): void {
    this.target = target;
  }

  private async run(name: keyof Actions, input: never): Promise<unknown> {
    this.startedCount += 1;
    this.running += 1;
    try {
      const answer = await (this.target[name] as (given: never) => Promise<unknown>)(input);
      this.answeredCount += 1;
      return answer;
    } finally {
      this.running -= 1;
    }
  }
}
