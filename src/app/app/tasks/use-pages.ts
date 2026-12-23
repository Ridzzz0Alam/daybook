"use client";

import { useRef, useState } from "react";
import { fetchCompletedPage, fetchOpenPage } from "./api";
import { receiveColumnPage, receiveCompletedPage, receiveOpenPage } from "./receive";
import type { TaskView } from "./task-store";
import { useTasks } from "./tasks-provider";

/** `ready` means that there is a next page and nothing is asking for it. */
export type MorePages = { status: "ready" | "loading" | "failed" | "end"; load: () => void };

/** Gets the next page of a list's open or completed tasks, or of a column of its board, one at a time. */
export function usePages(
  view: TaskView,
  listId: string,
  kind: "open" | "completed" | { columnId: string | null },
): MorePages {
  const { store } = useTasks();
  const [status, setStatus] = useState<"ready" | "loading" | "failed">("ready");
  const loading = useRef(false);
  const list = view.lists.get(listId);

  async function load() {
    if (loading.current) return;
    loading.current = true;
    setStatus("loading");
    try {
      if (kind === "open") {
        await store.read(
          async (saved) => {
            // Not from `view`: a move that is being saved can change where the next page starts.
            const after = saved.lists.get(listId)?.openNext ?? undefined;
            return { after, page: await fetchOpenPage(listId, after) };
          },
          (state, { after, page }) => receiveOpenPage(state, listId, after, page),
        );
      } else if (kind !== "completed") {
        const { columnId } = kind;
        await store.read(
          async (saved) => {
            const after = saved.lists.get(listId)?.columns?.get(columnId)?.next ?? undefined;
            return { after, page: await fetchOpenPage(listId, after, columnId) };
          },
          (state, { after, page }) => receiveColumnPage(state, listId, columnId, after, page),
        );
      } else {
        const after = list?.completedNext ?? undefined;
        await store.read(
          () => fetchCompletedPage(listId, after),
          (state, page) => receiveCompletedPage(state, listId, after, page),
        );
      }
      setStatus("ready");
    } catch {
      setStatus("failed");
    } finally {
      loading.current = false;
    }
  }

  const next =
    typeof kind === "object"
      ? list?.columns?.get(kind.columnId)?.next
      : { open: list?.openNext, completed: list?.completedNext }[kind];
  return { status: next === null ? "end" : status, load: () => void load() };
}
