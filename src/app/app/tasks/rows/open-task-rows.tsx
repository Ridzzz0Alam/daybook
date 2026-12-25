"use client";

import { Droppable } from "@hello-pangea/dnd";
import type { NeighbourTarget } from "../../shell/neighbours";
import { draggableRow, liftedRow, Reorder } from "./reorder";
import { TaskRowContent, taskRow } from "./task-row";
import { TaskRows, type TaskRowsProps } from "./task-rows";
import type { StoredTask } from "../store/task-state";

/** The open tasks of a list, which the user can drag into another order. */
export function OpenTaskRows({
  onMove,
  ...props
}: Omit<TaskRowsProps, "label" | "drag"> & { onMove: (task: StoredTask, target: NeighbourTarget) => void }) {
  const { tasks, total } = props;
  return (
    <Reorder tasks={tasks} total={total} onMove={onMove}>
      {(dropIndex) => (
        <Droppable
          droppableId="open-tasks"
          mode="virtual"
          // The row itself leaves the page when the list scrolls away from it, so a copy is dragged.
          renderClone={({ innerRef, draggableProps, dragHandleProps }, _snapshot, { source }) => {
            const task = tasks[source.index];
            return (
              <div
                ref={innerRef}
                {...draggableProps}
                data-lifted
                className={`${taskRow} ${draggableRow} ${liftedRow}`}
              >
                {task ? <TaskRowContent {...props} task={task} handle={dragHandleProps} /> : null}
              </div>
            );
          }}
        >
          {(droppable) => <TaskRows {...props} label="Open tasks" drag={{ droppable, dropIndex }} />}
        </Droppable>
      )}
    </Reorder>
  );
}
