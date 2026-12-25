"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { iconButton } from "../dates/date-field";
import { weekdayText } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import { useAnnounce } from "../shell/app-shell";
import { Dialog } from "../shell/dialog";
import { CloseIcon } from "../shell/icons";
import { Modal } from "../shell/modal";
import { knownRepeat, occurrenceOf } from "../tasks/store/repeat-state";
import type { StoredTask } from "../tasks/store/task-state";
import { useKnownTasks } from "../tasks/store/tasks-provider";
import type { RuleOutcome, SavedRule } from "../tasks/actions/use-repeat-changes";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import { RepeatForm } from "./repeat-form";

/**
 * The dialog that makes a task repeat, and changes or removes its rule. Nothing is saved before "Save". `onSplit` gets the
 * id of the new task if the later occurrences became one.
 */
export function RepeatDialog({
  task: opened,
  changes,
  onClose,
  onSplit,
}: {
  /** With a later occurrence, the rule changes from that one on. */
  task: StoredTask;
  changes: TaskChanges;
  onClose: () => void;
  onSplit?: (newId: string) => void;
}) {
  const id = useId();
  const announce = useAnnounce();
  const context = useDates();
  const closeButton = useRef<HTMLButtonElement>(null);
  /** The current task, with its rule. It was perhaps changed elsewhere, and read again, while this is open. */
  const known = useKnownTasks().tasks.get(opened.id);
  const repeat = known && knownRepeat(known);
  const task = known && opened.isLater ? (occurrenceOf(known, opened.occurrenceDate) ?? opened) : known;
  const isGone = known === undefined;
  const isLoading = !isGone && repeat === undefined;
  const [hasFailed, setFailed] = useState(false);
  const [isAsking, setAsking] = useState(false);

  const load = useEffectEvent(() => changes.readAgain(opened.id));
  useEffect(() => {
    if (isLoading) void load().then((isRead) => setFailed(!isRead));
  }, [isLoading]);
  const closeGone = useEffectEvent(() => onClose());
  useEffect(() => {
    if (isGone) closeGone();
  }, [isGone]);

  function handleSaved({ message, newId }: SavedRule) {
    if (newId) onSplit?.(newId);
    announce(message);
  }

  return (
    <>
      <Modal
        labelledBy={`${id}-title`}
        initialFocus={closeButton}
        onClose={onClose}
        className="max-h-[calc(100dvh-1rem)] w-[min(calc(100vw-2rem),22rem)] max-w-none overflow-y-auto p-4"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id={`${id}-title`} className="text-base font-semibold">
            Repeat
          </h2>
          <button ref={closeButton} type="button" aria-label="Close" onClick={onClose} className={iconButton}>
            <CloseIcon />
          </button>
        </div>
        {!task || repeat === undefined ? (
          <p role={hasFailed ? "alert" : "status"} className={`py-8 text-center text-sm ${hasFailed ? "text-danger-ink" : "text-ink-secondary"}`}>
            {hasFailed ? "Could not load the repeat. Please try again." : "Loading…"}
          </p>
        ) : (
          <RepeatForm
            task={task}
            stored={repeat}
            changes={changes}
            onSaved={handleSaved}
            onClose={onClose}
            onStop={() => setAsking(true)}
          />
        )}
      </Modal>
      {isAsking && known ? (
        <StopDialog
          title={known.title}
          due={weekdayText(known, context)}
          onStop={(showError) => changes.stopRepeat(known, showError)}
          onSaved={handleSaved}
          onClose={(isDone) => {
            // It gives the focus back to its button first, and then the other dialog to what opened that.
            flushSync(() => setAsking(false));
            if (isDone) onClose();
          }}
        />
      ) : null}
    </>
  );
}

function StopDialog({
  title,
  due,
  onStop,
  onSaved,
  onClose,
}: {
  title: string;
  due: string;
  onStop: (showError: (message: string) => boolean) => Promise<RuleOutcome>;
  onSaved: (outcome: SavedRule) => void;
  /** `isDone` is for the other dialog, which then closes too. */
  onClose: (isDone: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  async function stop() {
    if (busy) return;
    setBusy(true);
    setError(null);
    const outcome = await onStop((message) => {
      if (isOpen.current) setError(message);
      return isOpen.current;
    });
    if (isOpen.current) {
      setBusy(false);
      if (outcome.status !== "failed") onClose(true);
    }
    if (outcome.status === "saved") onSaved(outcome);
  }

  return (
    <Dialog
      title="Stop repeating?"
      action="Stop repeating"
      danger
      busy={busy}
      error={error}
      onConfirm={() => void stop()}
      onClose={() => onClose(false)}
    >
      “{title}” stays, due {due}. Its later dates go away. Completed ones stay.
    </Dialog>
  );
}
