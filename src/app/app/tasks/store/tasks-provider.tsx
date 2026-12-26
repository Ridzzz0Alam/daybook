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
import type { Folder, List, ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { type Actions, ActionSwitch } from "../../actions/action-switch";
import type { Shown } from "../../sync/screen/from-copy";
import type { Snapshot } from "./receive";
import type { SaveResult } from "../actions/save-result";
import type { Change } from "./task-state";
import { type Outcome, TaskStore, type TaskView } from "./task-store";

type Tasks = {
  store: TaskStore;
  actionSwitch: ActionSwitch;
  save: (change: Change, send: () => Promise<SaveResult>) => Promise<Outcome>;
};

const TasksContext = createContext<Tasks | null>(null);

/** Holds one task store for all signed-in pages, so that lists, the sidebar and the task detail agree. */
export function TasksProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => new TaskStore());
  const [actionSwitch] = useState(() => new ActionSwitch());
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
  const tasks = useMemo(() => ({ store, actionSwitch, save }), [store, actionSwitch, save]);

  if (redirect) throw redirect.error;
  return <TasksContext value={tasks}>{children}</TasksContext>;
}

export function useTasks(): Tasks {
  const tasks = useContext(TasksContext);
  if (!tasks) throw new Error("useTasks needs a TasksProvider around it");
  return tasks;
}

/** Everything that the screens can change. It goes to the server or to the copy on the device. */
export const useActions = (): Actions => useTasks().actionSwitch.actions;

const NO_COPY = () => null;

/** What the copy on the device has, once the screens show it. */
export function useCopy(): Shown | null {
  const { store } = useTasks();
  return useSyncExternalStore(store.subscribe, store.getCopy, NO_COPY);
}

type FromServer = { list?: List; lists?: List[]; folders?: Folder[]; overview?: ListOverview; tag?: Tag; tags?: Tag[] };

/** What a part of the page got from the server or, once the screens show it, the same from the copy on the device. */
export function useFromCopy<Props extends FromServer>(props: Props): Props {
  const copy = useCopy();
  if (!copy) return props;
  const { overview, tags } = copy;
  const { list, tag } = props;
  const now: FromServer = {
    ...(props.overview && { overview }),
    ...(props.tags && { tags }),
    ...(props.lists && { lists: overview.lists }),
    ...(props.folders && { folders: overview.folders }),
    ...(list && { list: [overview.inbox, ...overview.lists].find(({ id }) => id === list.id) ?? list }),
    ...(tag && { tag: tags.find(({ id }) => id === tag.id) ?? tag }),
  };
  return { ...props, ...now };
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
