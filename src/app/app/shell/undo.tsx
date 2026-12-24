"use client";

import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { MAIN_CONTENT } from "./app-shell";
import { CloseIcon } from "./icons";
import { busyStyle } from "./styles";

const VISIBLE_MS = 8_000;

/** Something that was just done. `undo` answers with what to say then, and whether it worked. The button says "Undo", or `label`. */
export type Undoable = { message: string; label?: string; undo: () => Promise<{ ok: boolean; message: string }> };

type Undo = {
  /** Shows the message with "Undo", in place of an earlier one. The answer takes it away again. */
  offer: (undoable: Undoable) => () => void;
  /** Takes away whatever message is there. */
  clear: () => void;
};

const UndoContext = createContext<Undo>({ offer: () => () => {}, clear: () => {} });

export const useUndo = () => useContext(UndoContext);

type Shown = Undoable & { key: number };

/**
 * Holds the message with "Undo". It is outside the page and the drawer, so that it stays when either of them closes, and
 * can be reached while one of them covers the other.
 */
export function UndoProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [done, setDone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const lastKey = useRef(0);

  const offer = useCallback((undoable: Undoable) => {
    lastKey.current += 1;
    const key = lastKey.current;
    setDone("");
    setError(null);
    setShown({ ...undoable, key });
    return () => setShown((current) => (current?.key === key ? null : current));
  }, []);
  const clear = useCallback(() => {
    setShown(null);
    setError(null);
  }, []);
  const undo = useMemo(() => ({ offer, clear }), [offer, clear]);

  /** The focus was in the message, which goes away. */
  function close() {
    document.getElementById(MAIN_CONTENT)?.focus();
    clear();
  }

  async function run({ key, undo: undoIt }: Shown) {
    const result = await undoIt();
    // Something else may have been deleted meanwhile. The message is about that now, and stays.
    if (lastKey.current === key || !result.ok) close();
    if (result.ok) setDone(result.message);
    else setError(result.message);
  }

  return (
    <UndoContext value={undo}>
      {children}
      <div role="status">
        <p className="sr-only">{done}</p>
        {shown ? (
          <Toast key={shown.key} message={shown.message} label={shown.label} onUndo={() => run(shown)} onClose={close} />
        ) : null}
      </div>
      <div role="alert">{error ? <Toast message={error} onClose={close} /> : null}</div>
    </UndoContext>
  );
}

const button =
  "inline-flex h-11 shrink-0 items-center justify-center rounded-lg text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-toast-ink lg:h-10";

/** Goes away by itself, but not while the pointer or the focus is on it. */
function Toast({
  message,
  label = "Undo",
  onUndo,
  onClose,
}: {
  message: string;
  label?: string;
  onUndo?: () => Promise<void>;
  onClose: () => void;
}) {
  const [isHovered, setHovered] = useState(false);
  const [isFocused, setFocused] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const { clear } = useUndo();
  const remaining = useRef(VISIBLE_MS);
  // An error stays until it is dismissed.
  const isPaused = isHovered || isFocused || isBusy || !onUndo;

  useEffect(() => {
    if (isPaused) return;
    const start = performance.now();
    const timer = setTimeout(clear, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= performance.now() - start;
    };
  }, [isPaused, clear]);

  return (
    <div
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // The task detail closes on an Escape that nothing else has used.
        event.preventDefault();
        onClose();
      }}
      className="fixed bottom-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center gap-2 rounded-xl bg-toast-bg py-1 pr-1 pl-4 text-sm text-toast-ink shadow-lg"
    >
      <p className="line-clamp-2 min-w-0 flex-1 break-words">{message}</p>
      {onUndo ? (
        <button
          type="button"
          aria-disabled={isBusy ? "true" : undefined}
          aria-busy={isBusy ? "true" : undefined}
          onClick={() => {
            if (isBusy) return;
            setBusy(true);
            void onUndo();
          }}
          className={`${button} px-3 underline underline-offset-4 ${busyStyle}`}
        >
          {label}
        </button>
      ) : null}
      <button type="button" aria-label="Dismiss" onClick={onClose} className={`${button} w-11 lg:w-10`}>
        <CloseIcon />
      </button>
    </div>
  );
}
