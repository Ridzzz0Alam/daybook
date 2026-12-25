"use client";

import { type ReactNode, type Ref, useEffect, useEffectEvent, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { TrashItem } from "@/modules/trash/domain/trash";
import { GONE_ERROR_MESSAGE } from "../lists/change-result";
import { useAnnounce } from "../shell/app-shell";
import { Dialog } from "../shell/dialog";
import { secondaryButton } from "../shell/styles";
import { useUndo } from "../shell/undo";
import { waitingFor } from "../tasks/store/task-state";
import { useTasks } from "../tasks/store/tasks-provider";
import * as actions from "./actions";
import { withoutItem } from "./trash-items";
import { TrashRow } from "./trash-row";
import { useTrash } from "./use-trash";

const FAILED_MESSAGE = "Could not complete that action. Please try again.";

/** For the store, which names every change after what it changes. */
const ALL = "trash";

/** What is being done, and what the user is being asked. Only one thing at a time. */
type Asking = { kind: "item"; item: TrashItem } | { kind: "all" };

export function TrashView({ version }: { version: string }) {
  const { save } = useTasks();
  const announce = useAnnounce();
  const { clear } = useUndo();
  const { items, status, hasMore, setItems, empty, load } = useTrash(version);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const rows = useRef<HTMLUListElement>(null);

  // What it offers to undo is on this page, with a button to restore it.
  useEffect(() => clear(), [clear]);

  /** Takes an item off the page, and moves the focus to the next one. */
  function leave(item: TrashItem, how: "restored" | "deleted") {
    const all = items ?? [];
    const index = all.findIndex(({ id }) => id === item.id);
    const neighbour = all[index + 1] ?? all[index - 1];
    flushSync(() => {
      setAsking(null);
      setItems((current) => current && withoutItem(current, item, how));
    });
    const row = neighbour && rows.current?.querySelector(`[data-item="${neighbour.id}"]`);
    (row?.querySelector("button") ?? heading.current)?.focus();
  }

  async function run(id: string, send: () => ReturnType<typeof actions.restoreTask>) {
    setBusy(id);
    setError(null);
    announce("");
    const outcome = await save(waitingFor(id), send);
    setBusy(null);
    return outcome;
  }

  async function restore(item: TrashItem) {
    if (busy) return;
    const { id, kind, name } = item;
    const outcome = await run(id, () => (kind === "list" ? actions.restoreList({ id }) : actions.restoreTask({ id })));
    if (outcome === "failed" || outcome === "invalid") return setError(FAILED_MESSAGE);
    leave(item, "restored");
    if (outcome === "not_found") return setError(GONE_ERROR_MESSAGE);
    announce(`Restored “${name}”${kind === "task" && item.isListDeleted ? " to Inbox" : ""}.`);
  }

  async function deleteForGood(item: TrashItem) {
    if (busy) return;
    const { id, kind, name } = item;
    const outcome = await run(id, () =>
      kind === "list" ? actions.deleteListForGood({ id }) : actions.deleteTaskForGood({ id }),
    );
    if (outcome === "failed" || outcome === "invalid") return setError(FAILED_MESSAGE);
    // `not_found` says that it is gone already, as when the answer to an earlier try was lost.
    leave(item, "deleted");
    announce(`Deleted “${name}” for good.`);
  }

  async function emptyAll() {
    if (busy) return;
    const outcome = await run(ALL, () => actions.emptyTrash());
    if (outcome !== "saved") return setError(FAILED_MESSAGE);
    flushSync(() => {
      setAsking(null);
      empty();
    });
    heading.current?.focus();
    announce("Trash is empty.");
  }

  function ask(next: Asking | null) {
    if (busy) return;
    setError(null);
    setAsking(next);
  }

  if (!items && status === "loading") return <TrashSkeleton />;

  const dialog = asking && {
    busy: busy !== null,
    error,
    danger: true,
    onClose: () => ask(null),
  };

  return (
    <TrashFrame
      headingRef={heading}
      action={
        items && items.length > 0 ? (
          <button
            type="button"
            onClick={() => ask({ kind: "all" })}
            className={`${secondaryButton} shrink-0 text-danger-ink`}
          >
            Empty trash
          </button>
        ) : null
      }
    >
      {error && !asking ? (
        <p role="alert" className="mt-4 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      {items?.length === 0 && !hasMore ? (
        <div className="py-16 text-center text-sm">
          <p>Trash is empty.</p>
          <p className="mt-1 text-ink-secondary">Deleted tasks and lists will appear here.</p>
        </div>
      ) : null}
      {items && items.length > 0 ? (
        <ul ref={rows} aria-label="Deleted items" className="mt-4">
          {items.map((item) => (
            <TrashRow
              key={item.id}
              item={item}
              busy={busy === item.id && !asking}
              onRestore={() => void restore(item)}
              onDelete={() => ask({ kind: "item", item })}
            />
          ))}
        </ul>
      ) : null}
      {hasMore && status === "ready" ? <LoadWhenSeen key={items?.length} onSeen={load} /> : null}
      {items && status === "loading" ? (
        <p role="status" className="py-3 text-center text-sm text-ink-secondary">
          Loading more…
        </p>
      ) : null}
      {status === "failed" ? (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-3 text-sm text-danger-ink">
          Could not load the trash.
          <button type="button" onClick={load} className={`${secondaryButton} text-ink-primary`}>
            Try again
          </button>
        </div>
      ) : null}
      {dialog && asking.kind === "all" ? (
        <Dialog {...dialog} title="Empty trash?" action="Empty trash" onConfirm={() => void emptyAll()}>
          All items in the Trash will be permanently deleted. This cannot be undone.
        </Dialog>
      ) : null}
      {dialog && asking.kind === "item" ? (
        <Dialog
          {...dialog}
          title={`Delete “${asking.item.name}” for good?`}
          action="Delete for good"
          onConfirm={() => void deleteForGood(asking.item)}
        >
          {asking.item.kind === "list"
            ? "This list and the tasks deleted with it will be permanently removed. Tasks you deleted separately before it will stay in the Trash. This cannot be undone."
            : "This cannot be undone."}
        </Dialog>
      ) : null}
    </TrashFrame>
  );
}

function TrashFrame({
  headingRef,
  action,
  children,
}: {
  headingRef?: Ref<HTMLHeadingElement>;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 pb-24 sm:px-6">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
          Trash
        </h1>
        {action}
      </div>
      <p className="mt-1 text-sm text-ink-secondary">
        Deleted tasks and lists stay here until you restore them or delete them for good.
      </p>
      {children}
    </div>
  );
}

export function TrashSkeleton() {
  return (
    <TrashFrame>
      <p className="sr-only">Loading trash…</p>
      <div aria-hidden="true" className="mt-4 animate-pulse space-y-3 motion-reduce:animate-none">
        {[1, 2, 3, 4].map((row) => (
          <div key={row} className="h-14 rounded-lg bg-surface-active" />
        ))}
      </div>
    </TrashFrame>
  );
}

/** Asks for the next page a little before the end of this one is in view. */
function LoadWhenSeen({ onSeen }: { onSeen: () => void }) {
  const end = useRef<HTMLDivElement>(null);
  const seen = useEffectEvent(onSeen);
  useEffect(() => {
    if (!end.current) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) seen();
    }, { rootMargin: "300px" });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={end} />;
}
