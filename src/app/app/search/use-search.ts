"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isSearchText, type SearchCursor, type SearchMatch, type SearchPage } from "@/modules/tasks/domain/search";
import { fetchSearch } from "../tasks/store/api";
import { receiveTasks } from "../tasks/store/receive";
import { useCopy, useTasks } from "../tasks/store/tasks-provider";
import type { MorePages } from "../tasks/store/use-pages";
import { searchCopy } from "./search-copy";

/** What was found, in order. The tasks themselves are in the task store, where changes to them show at once. */
type Results = { query: string; matches: ReadonlyMap<string, SearchMatch>; next: SearchCursor | null };

type Found = Pick<Results, "matches" | "next">;

/**
 * Searches when `query` changes, when `version` does (the server refreshed the page), and on `again`. `store.read` waits
 * for changes that are being saved, so a task that was added just now is found. A new search takes the place of the last.
 */
export function useSearch(query: string, version: string) {
  const { store } = useTasks();
  const [results, setResults] = useState<Results | null>(null);
  const [failedQuery, setFailedQuery] = useState<string | null>(null);
  const [moreStatus, setMoreStatus] = useState<"ready" | "loading" | "failed">("ready");
  const [attempt, setAttempt] = useState(0);
  const running = useRef<AbortController | null>(null);
  const hasCopy = useCopy() !== null;
  const canSearch = query !== "" && isSearchText(query);

  const read = useCallback(
    async (after: SearchCursor | null, { signal }: AbortController): Promise<Found> => {
      let found: SearchPage = { tasks: [], next: null };
      await store.read(
        async () => {
          found = await fetchSearch(query, after, signal);
          return found.tasks;
        },
        (state, tasks) => (signal.aborted ? state : receiveTasks(state, tasks)),
      );
      if (store.getCopy()) return { matches: searchCopy(store.getView().tasks.values(), query), next: null };
      return { matches: new Map(found.tasks.map(({ id, match }) => [id, match])), next: found.next };
    },
    [store, query],
  );

  useEffect(() => {
    if (!canSearch) return;
    const controller = new AbortController();
    running.current = controller;
    read(null, controller).then(
      (page) => {
        if (controller.signal.aborted) return;
        setResults({ query, ...page });
        setMoreStatus("ready");
        setFailedQuery(null);
      },
      () => {
        if (!controller.signal.aborted) setFailedQuery(query);
      },
    );
    return () => controller.abort();
  }, [read, query, canSearch, version, attempt, hasCopy]);

  async function readMore(after: SearchCursor) {
    const controller = running.current;
    if (!controller || moreStatus === "loading") return;
    setMoreStatus("loading");
    try {
      const page = await read(after, controller);
      if (controller.signal.aborted) return;
      setResults((current) =>
        current && { ...current, matches: new Map([...current.matches, ...page.matches]), next: page.next },
      );
      setMoreStatus("ready");
    } catch {
      if (!controller.signal.aborted) setMoreStatus("failed");
    }
  }

  const current = results?.query === query ? results : null;
  const next = current?.next ?? null;
  const more: MorePages = {
    status: next ? moreStatus : "end",
    load: () => {
      if (next) void readMore(next);
    },
  };
  const status = !canSearch ? "idle" : failedQuery === query ? "failed" : current ? "ready" : "loading";

  return {
    status: status as "idle" | "failed" | "ready" | "loading",
    matches: current?.matches ?? new Map<string, SearchMatch>(),
    more,
    again() {
      setFailedQuery(null);
      setAttempt((count) => count + 1);
    },
  };
}
