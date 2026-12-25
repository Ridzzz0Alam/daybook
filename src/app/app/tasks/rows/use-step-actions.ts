import { flushSync } from "react-dom";
import type { MenuAction } from "../../shell/action-menu";
import { useAnnounce } from "../../shell/app-shell";
import { type NeighbourTarget, stepTarget } from "../../shell/neighbours";
import type { StoredTask } from "../store/task-state";

/** "Move up" and "Move down" for the menu of each of `tasks`. At the ends they stay, so that the menu keeps its shape. */
export function useStepActions(
  tasks: StoredTask[],
  total: number,
  onMove: (task: StoredTask, target: NeighbourTarget) => void,
) {
  const announce = useAnnounce();
  const ids = tasks.map(({ id }) => id);

  return (task: StoredTask): MenuAction[] =>
    (["up", "down"] as const).map((direction) => {
      const target = stepTarget(ids, task.id, direction);
      return {
        label: `Move ${direction}`,
        disabled: !target,
        onSelect: () => {
          if (!target) return;
          const position = ids.indexOf(task.id) + (direction === "up" ? 0 : 2);
          announce(`${task.title} moved to position ${position} of ${total}.`);
          flushSync(() => onMove(task, target));
          // The menu gave the focus back to its button, which may now be just outside the part in view.
          document.activeElement?.scrollIntoView({ block: "nearest" });
        },
      };
    });
}
