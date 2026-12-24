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
import { knownRepeat, occurrenceOf } from "../tasks/repeat-state";
import type { StoredTask } from "../tasks/task-state";
import { useKnownTasks } from "../tasks/tasks-provider";
import type { RuleOutcome } from "../tasks/use-repeat-changes";
import type { TaskChanges } from "../tasks/use-task-changes";
import { RepeatForm } from "./repeat-form";

/**
 * The dialog that makes a task repeat, and changes or removes its rule. Nothing is saved before "Save". `onClose` gets the id
 * of the new task if the later occurrences became one.
 */
export function RepeatDialog({
  task: opened,
  changes,
  onClose,
}: {
  /** With a later occurrence, the rule changes from that one on. */
  task: StoredTask;
  changes: TaskChanges;
  onClose: (newId?: string) => void;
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

  function close(outcome: RuleOutcome | null) {
    const isSaved = outcome?.status === "saved";
    onClose(isSaved ? outcome.newId : undefined);
    if (isSaved) announce(outcome.message);
  }

  return (
    <>
      <Modal
        labelledBy={`${id}-title`}
        initialFocus={closeButton}
        onClose={() => onClose()}
        className="max-h-[calc(100dvh-1rem)] w-[min(calc(100vw-2rem),22rem)] overflow-y-auto p-4"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id={`${id}-title`} className="text-base font-semibold">
            Repeat
          </h2>
          <button ref={closeButton} type="button" aria-label="Close" onClick={() => onClose()} className={iconButton}>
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
            onDone={close}
            onCancel={() => onClose()}
            onStop={() => setAsking(true)}
          />
        )}
      </Modal>
      {isAsking && known ? (
        <StopDialog
          title={known.title}
          due={weekdayText(known, context)}
          onStop={(showError) => changes.stopRepeat(known, showError)}
          onClose={(outcome) => {
            // It gives the focus back to its button first, and then the other dialog to what opened that.
            flushSync(() => setAsking(false));
            if (outcome) close(outcome);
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
  onClose,
}: {
  title: string;
  due: string;
  onStop: (showError: (message: string) => boolean) => Promise<RuleOutcome>;
  onClose: (outcome?: RuleOutcome) => void;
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
    if (!isOpen.current) return;
    setBusy(false);
    if (outcome.status !== "failed") onClose(outcome);
  }

  return (
    <Dialog
      title="Stop repeating?"
      action="Stop repeating"
      danger
      busy={busy}
      error={error}
      onConfirm={() => void stop()}
      onClose={() => onClose()}
    >
      “{title}” stays, due {due}. Its later dates go away. Completed ones stay.
    </Dialog>
  );
}
