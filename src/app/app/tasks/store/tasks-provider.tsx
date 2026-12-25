"use client";

import { unstable_rethrow } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type { Snapshot } from "./receive";
import type { SaveResult } from "../actions/save-result";
import type { Change } from "./task-state";
import { type Outcome, TaskStore, type TaskView } from "./task-store";

type Tasks = {
  store: TaskStore;
  save: (change: Change, send: () => Promise<SaveResult>) => Promise<Outcome>;
};

const TasksContext = createContext<Tasks | null>(null);

/** Holds one task store for all signed-in pages, so that lists, the sidebar and the task detail agree. */
export function TasksProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => new TaskStore());
  const [redirect, setRedirect] = useState<{ error: unknown } | null>(null);

  const save = useCallback<Tasks["save"]>(
    (change, send) =>
      store.save(change, async () => {
        try {
          return await send();
        } catch (thrown) {
          try {
            unstable_rethrow(thrown);
          } catch (error) {
            // The session has ended. Next.js acts on this error only when it is thrown while rendering.
            setRedirect({ error });
          }
          throw thrown;
        }
      }),
    [store],
  );
  const tasks = useMemo(() => ({ store, save }), [store, save]);

  if (redirect) throw redirect.error;
  return <TasksContext value={tasks}>{children}</TasksContext>;
}

export function useTasks(): Tasks {
  const tasks = useContext(TasksContext);
  if (!tasks) throw new Error("useTasks needs a TasksProvider around it");
  return tasks;
}

/** What the browser knows about tasks. */
export function useKnownTasks(): TaskView {
  const { store } = useTasks();
  return useSyncExternalStore(store.subscribe, store.getView, store.getServerView);
}

/** The same, with what the server sent along for this part of the page. */
export function useTaskView(snapshot: Snapshot): TaskView {
  const { store } = useTasks();
  const view = useKnownTasks();
  useLayoutEffect(() => store.receive(snapshot), [store, snapshot]);
  return store.withSnapshot(view, snapshot);
}
