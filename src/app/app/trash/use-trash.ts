"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TrashItem, TrashPage } from "@/modules/trash/domain/trash";
import { fetchTrash } from "../tasks/store/api";
import { useCopy, useTasks } from "../tasks/store/tasks-provider";
import { withoutItem } from "./trash-items";

export type LoadStatus = "ready" | "loading" | "failed";

/**
 * What is in the trash, a page at a time. It is read from the browser and not sent with the page: something deleted just
 * now may still be on its way, and `store.read` waits for that. `version` changes when the server refreshed the page. The
 * copy on the device has all of it.
 */
export function useTrash(version: string) {
  const { store } = useTasks();
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [next, setNext] = useState<TrashPage["next"]>(null);
  const [status, setStatus] = useState<LoadStatus>("loading");
  const lastRead = useRef(0);
  const copy = useCopy();
  const hasCopy = copy !== null;
  /** Deleted for good, which the copy hears of from the server a little later. */
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());

  /** `receive` gets nothing if the page could not be read. It is not called if a later read has replaced this one. */
  const read = useCallback(
    async (after: TrashPage["next"], receive: (page: TrashPage | undefined) => void) => {
      lastRead.current += 1;
      const thisRead = lastRead.current;
      let page: TrashPage | undefined;
      try {
        await store.read(
          async () => {
            page = await fetchTrash(after);
          },
          (state) => state,
        );
      } catch {
        page = undefined;
      }
      if (thisRead === lastRead.current) receive(page);
    },
    [store],
  );

  useEffect(() => {
    if (hasCopy) return;
    void read(null, (page) => {
      setStatus(page ? "ready" : "failed");
      if (!page) return;
      setItems(page.items);
      setNext(page.next);
    });
    return () => {
      lastRead.current += 1;
    };
  }, [read, version, hasCopy]);

  function readMore() {
    setStatus("loading");
    void read(items ? next : null, (page) => {
      setStatus(page ? "ready" : "failed");
      if (!page) return;
      setItems((current) => {
        const known = new Set(current?.map((item) => item.id));
        return [...(current ?? []), ...page.items.filter((item) => !known.has(item.id))];
      });
      setNext(page.next);
    });
  }

  if (copy) {
    const items = copy.trash.filter(({ id }) => !gone.has(id));
    return {
      items,
      status: "ready" as const,
      hasMore: false,
      take(item: TrashItem, how: "restored" | "deleted") {
        if (how === "deleted") setGone(new Set([...gone, item.id]));
      },
      empty: () => setGone(new Set([...gone, ...items.map(({ id }) => id)])),
      load() {},
    };
  }

  return {
    items,
    status,
    hasMore: next !== null,
    /** Takes an item off the page. */
    take: (item: TrashItem, how: "restored" | "deleted") => setItems((current) => current && withoutItem(current, item, how)),
    /** Everything is gone, so there is no next page either. */
    empty() {
      setItems([]);
      setNext(null);
    },
    /** The next page, or the first one again if there is none yet. */
    load() {
      if (status !== "loading") readMore();
    },
  };
}
