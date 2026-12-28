"use client";

import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { momentText } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import { InfoIcon } from "../../shell/icons";
import { focusRing, secondaryButton } from "../../shell/styles";
import { useUndo } from "../../shell/undo";
import { useCopy, useTasks } from "../../tasks/store/tasks-provider";
import type { NoteVersion } from "../screen/from-copy";
import { CopyButton } from "../status/copy-button";
import { useDevice } from "../sync-provider";
import { addToNotes, dismissVersion } from "./note-changes";

const TOO_LONG = "The notes would be longer than 20,000 characters. Copy the text instead.";
const FAILED = "Could not save this. Please try again.";
const NOTHING: readonly NoteVersion[] = [];

/** Texts of these notes that lost against that of another device, until the user has done something with them (`ui.md` 3). */
export function EarlierNotes({
  taskId,
  notes,
  flush,
}: {
  taskId: string;
  /** The field that they belong to. */
  notes: RefObject<HTMLTextAreaElement | null>;
  /** Saves what is in the field. False if that is not possible. */
  flush: () => Promise<boolean>;
}) {
  const versions = useCopy()?.noteVersions.get(taskId) ?? NOTHING;
  const device = useDevice();
  const { store } = useTasks();
  const { offer } = useUndo();
  const list = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);
  const isBusy = useRef(false);

  // Said here and not in the frame, where "Back online" comes at the same moment and would take its place.
  const [atStart] = useState(() => new Set(versions.map(({ id }) => id)));
  const isNew = versions.some(({ id }) => !atStart.has(id));

  /** One thing at a time. The focus goes on before the box goes away. */
  async function run(version: NoteVersion, act: () => Promise<string | null>) {
    if (isBusy.current) return;
    isBusy.current = true;
    setError(null);
    const message = await act().catch(() => FAILED);
    isBusy.current = false;
    if (message) return setError({ id: version.id, message });
    const index = versions.indexOf(version);
    const next = versions[index + 1] ?? versions[index - 1];
    const box = next && list.current?.querySelector<HTMLElement>(`[data-version="${next.id}"]`);
    (box ?? notes.current)?.focus();
  }

  const add = (version: NoteVersion) =>
    run(version, async () => {
      if (!device) return FAILED;
      // What is in the field comes first, also what was typed a moment ago. If that cannot be saved, the field says why.
      if (!(await flush())) return "Save the notes first. Then this text can be added.";
      const { outcome, undo } = await addToNotes(device, taskId, version);
      if (!undo) return outcome === "too_long" ? TOO_LONG : FAILED;
      offer({
        message: "Added the other text to the notes.",
        undo: async () => {
          const ok = !store.drafts.has(`${taskId}:notes`) && (await undo());
          return { ok, message: ok ? "The notes are as before." : "The notes were changed since, so this cannot be undone." };
        },
      });
      return null;
    });

  const dismiss = (version: NoteVersion) =>
    run(version, async () => {
      if (!device || !(await dismissVersion(device, version, true))) return FAILED;
      offer({
        message: "Dismissed the other text.",
        undo: async () => {
          const ok = await dismissVersion(device, version, false);
          return { ok, message: ok ? "The other text is back." : FAILED };
        },
      });
      return null;
    });

  // Without the copy on the device there are none, ever.
  if (!device) return null;
  return (
    <div ref={list} className={versions.length > 0 ? "space-y-3" : "sr-only"}>
      <p role="status" className="sr-only">
        {isNew ? "These notes were also changed on another device. The other text is below them." : ""}
      </p>
      {versions.map((version) => (
        <Version
          key={version.id}
          version={version}
          error={error?.id === version.id ? error.message : null}
          onAdd={() => void add(version)}
          onDismiss={() => void dismiss(version)}
        />
      ))}
    </div>
  );
}

function Version({ version, error, onAdd, onDismiss }: { version: NoteVersion; error: string | null; onAdd: () => void; onDismiss: () => void }) {
  const id = useId();
  const dates = useDates();
  const text = useRef<HTMLParagraphElement>(null);
  const [isLong, setLong] = useState(false);
  const [isWhole, setWhole] = useState(false);

  useEffect(() => {
    const element = text.current;
    if (!element || isWhole) return;
    const observer = new ResizeObserver(() => setLong(element.scrollHeight > element.clientHeight + 1));
    observer.observe(element);
    return () => observer.disconnect();
  }, [isWhole]);

  return (
    <section
      aria-label="Other version of the notes"
      data-version={version.id}
      tabIndex={-1}
      className={`rounded-lg border border-border-control bg-surface-canvas p-3 text-sm ${focusRing}`}
    >
      <div className="flex gap-2">
        <span className="mt-0.5 text-ink-secondary">
          <InfoIcon />
        </span>
        <p>
          These notes were also changed on another device at the same time. Other text, from {momentText(version.writtenAt, dates)}:
        </p>
      </div>
      <p ref={text} id={`${id}-text`} className={`mt-2 rounded-lg bg-surface-card px-3 py-2 break-words whitespace-pre-wrap ${isWhole ? "" : "line-clamp-6"}`}>
        {version.text}
      </p>
      {isLong ? (
        <button
          type="button"
          aria-expanded={isWhole}
          aria-controls={`${id}-text`}
          onClick={() => setWhole(!isWhole)}
          className={`mt-1 inline-flex min-h-11 items-center rounded-lg underline underline-offset-4 lg:min-h-10 ${focusRing}`}
        >
          {isWhole ? "Show less" : "Show all"}
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-danger-ink">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <CopyButton text={version.text} />
        <button type="button" onClick={onAdd} className={secondaryButton}>
          Add to notes
        </button>
        <button type="button" onClick={onDismiss} className={secondaryButton}>
          Dismiss
        </button>
      </div>
    </section>
  );
}
