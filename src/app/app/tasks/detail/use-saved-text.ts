"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { CHANGE_ERROR_MESSAGE } from "../../lists/change-result";
import { editing } from "../store/task-state";
import { useActions, useTasks } from "../store/tasks-provider";

type Field = {
  taskId: string;
  name: "title" | "notes";
  /** What is stored for a text as typed. */
  clean: (text: string) => string;
  isValid: (value: string) => boolean;
  invalidMessage: string;
  /** Saves by itself this long after the last key. Without it, only `flush` saves. */
  autosaveMs?: number;
  /** Called instead of showing the error here, when the field is already closed. */
  onUnsaved: () => void;
};

/**
 * A text field that saves by itself. What the user typed is a draft until the server has it: an invalid text or a failed
 * save leaves it in the field, and closing the field keeps it in the store.
 */
export function useSavedText({ taskId, name, clean, isValid, invalidMessage, autosaveMs, onUnsaved }: Field) {
  const { store, save } = useTasks();
  const actions = useActions();
  const field = `${taskId}:${name}`;
  const [draft, setDraft] = useState(() => store.drafts.get(field));
  const [error, setError] = useState(() => (store.drafts.has(field) ? CHANGE_ERROR_MESSAGE : null));
  const [phase, setPhase] = useState<"idle" | "saving" | "saved">("idle");
  const saving = useRef<{ value: string; done: Promise<boolean> } | null>(null);
  const isOpen = useRef(true);

  const task = () => store.getView().tasks.get(taskId);
  const stored = () => task()?.[name];
  /** The text in the field goes on from what is stored now. */
  const rebase = () => store.draftBases.set(field, { text: stored(), clock: task()?.notesClock });

  /** The clock of the notes that the user typed over. If the draft is older than the copy on the device, their text says whether they are still the same. */
  function basedOn(): string | null | undefined {
    const base = store.draftBases.get(field);
    const now = store.getCopy()?.tasks.tasks.get(taskId);
    if (!base || base.clock !== undefined || !now) return base?.clock;
    return base.text === now.notes ? now.notesClock : null;
  }

  function change(text: string) {
    if (!store.drafts.has(field)) rebase();
    store.drafts.set(field, text);
    setDraft(text);
    setError(null);
    setPhase("idle");
  }

  function drop() {
    store.drafts.delete(field);
    store.draftBases.delete(field);
    setDraft(undefined);
    setError(null);
  }

  function refuse(message: string): false {
    setPhase("idle");
    setError(message);
    if (!isOpen.current) onUnsaved();
    return false;
  }

  async function send(value: string): Promise<boolean> {
    setPhase("saving");
    const edit = { [name]: value };
    const outcome = await save(editing(taskId, edit), () => actions.changeTask({ id: taskId, ...edit, ...(name === "notes" && { basedOn: basedOn() }) }));
    if (saving.current?.value === value) saving.current = null;
    // The user may have typed on since. That is a draft of its own.
    const current = store.drafts.get(field);
    const isLatest = current !== undefined && clean(current) === value;
    if (outcome === "saved") {
      // Otherwise there is newer text, and "saved" would not be true of that.
      if (isLatest) {
        drop();
        setPhase("saved");
      } else rebase();
      return true;
    }
    if (outcome === "not_found") {
      drop();
      setPhase("idle");
      store.remove(taskId);
      return true;
    }
    return refuse(outcome === "invalid" ? invalidMessage : CHANGE_ERROR_MESSAGE);
  }

  /** Saves the draft, if there is one. False if it could not be saved. */
  async function flush(): Promise<boolean> {
    const text = store.drafts.get(field);
    if (text === undefined) return true;
    // The task was deleted. What could be saved was sent before that, when the field lost the focus.
    if (!store.getView().tasks.has(taskId)) {
      drop();
      return true;
    }
    const value = clean(text);
    if (saving.current?.value === value) return saving.current.done;
    if (!isValid(value)) return refuse(invalidMessage);
    if (!saving.current && value === stored()) {
      drop();
      return true;
    }
    const done = send(value);
    saving.current = { value, done };
    return done;
  }

  const flushLatest = useEffectEvent(() => void flush());

  useEffect(() => {
    if (draft === undefined || autosaveMs === undefined || error) return;
    const timer = setTimeout(() => flushLatest(), autosaveMs);
    return () => clearTimeout(timer);
  }, [draft, autosaveMs, error]);

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
      flushLatest();
    };
  }, []);

  const hasDraft = draft !== undefined;
  useEffect(() => {
    if (!hasDraft) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasDraft]);

  return { draft, error, phase, change, flush };
}
