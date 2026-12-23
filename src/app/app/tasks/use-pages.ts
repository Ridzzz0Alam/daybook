"use client";

import { useRef, useState } from "react";
import { fetchCompletedPage, fetchOpenPage, fetchTaggedPage } from "./api";
import { receiveColumnPage, receiveCompletedPage, receiveOpenPage, receiveTaggedPage } from "./receive";
import type { TaskView } from "./task-store";
import { useTasks } from "./tasks-provider";

/** `ready` means that there is a next page and nothing is asking for it. */
export type MorePages = { status: "ready" | "loading" | "failed" | "end"; load: () => void };

/** Gets the next page of a list's open or completed tasks, of a column of its board, or of a tag's tasks, one at a time. */
export function usePages(
  view: TaskView,
  id: string,
  kind: "open" | "completed" | "tagged" | { columnId: string | null },
): MorePages {
  const { store } = useTasks();
  const [status, setStatus] = useState<"ready" | "loading" | "failed">("ready");
  const loading = useRef(false);
  const list = view.lists.get(id);

  async function load() {
    if (loading.current) return;
    loading.current = true;
    setStatus("loading");
    try {
      if (kind === "open") {
        await store.read(
          async (saved) => {
            // Not from `view`: a move that is being saved can change where the next page starts.
            const after = saved.lists.get(id)?.openNext ?? undefined;
            return { after, page: await fetchOpenPage(id, after) };
          },
          (state, { after, page }) => receiveOpenPage(state, id, after, page),
        );
      } else if (kind === "tagged") {
        const after = view.tags.get(id)?.next ?? undefined;
        await store.read(
          () => fetchTaggedPage(id, after),
          (state, page) => receiveTaggedPage(state, id, after, page),
        );
      } else if (kind !== "completed") {
        const { columnId } = kind;
        await store.read(
          async (saved) => {
            const after = saved.lists.get(id)?.columns?.get(columnId)?.next ?? undefined;
            return { after, page: await fetchOpenPage(id, after, columnId) };
          },
          (state, { after, page }) => receiveColumnPage(state, id, columnId, after, page),
        );
      } else {
        const after = list?.completedNext ?? undefined;
        await store.read(
          () => fetchCompletedPage(id, after),
          (state, page) => receiveCompletedPage(state, id, after, page),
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
      : { open: list?.openNext, completed: list?.completedNext, tagged: view.tags.get(id)?.next }[kind];
  return { status: next === null ? "end" : status, load: () => void load() };
}
