import { isNotes } from "@/modules/tasks/domain/text-rules";
import type { Device } from "../device";
import type { NewChange } from "../device-db";
import { keyOf } from "../device-store";
import type { NoteVersion } from "../screen/from-copy";

/** What came of it. `too_long`: the notes have no room for the text. */
export type NoteOutcome = "saved" | "too_long" | "failed";

/** The text after the notes, with an empty line between. */
export const joinNotes = (notes: string, text: string): string => (notes.trim() === "" ? text : `${notes.trimEnd()}\n\n${text}`);

const notesOf = (device: Device, taskId: string) => {
  const row = device.getView().shown.get(keyOf({ entity: "task", id: taskId }));
  return row && { text: String(row.fields.notes ?? ""), clock: row.clocks.notes ?? null };
};

const editNotes = (taskId: string, notes: string, basedOn: string | null): NewChange => ({ entity: "task", entityId: taskId, fields: { notes }, basedOn });

const setDismissed = ({ id }: NoteVersion, dismissed: boolean): NewChange => ({ entity: "noteVersion", entityId: id, fields: { dismissed }, basedOn: null });

/** Takes an earlier version of notes away, or brings it back. */
export async function dismissVersion(device: Device, version: NoteVersion, isDismissed: boolean): Promise<boolean> {
  return (await device.propose(setDismissed(version, isDismissed))) !== null;
}

/**
 * Puts an earlier version after the notes that are saved on the device, and takes it away. Both or neither. `undo` brings both back, unless the notes were
 * changed since.
 */
export async function addToNotes(device: Device, taskId: string, version: NoteVersion): Promise<{ outcome: NoteOutcome; undo?: () => Promise<boolean> }> {
  const before = notesOf(device, taskId);
  if (!before) return { outcome: "failed" };
  const text = joinNotes(before.text, version.text);
  if (!isNotes(text)) return { outcome: "too_long" };
  const added = await device.propose(editNotes(taskId, text, before.clock), setDismissed(version, true));
  if (!added) return { outcome: "failed" };
  return {
    outcome: "saved",
    undo: async () => {
      const now = notesOf(device, taskId);
      if (now?.text !== text) return false;
      return (await device.propose(editNotes(taskId, before.text, now.clock), setDismissed(version, false))) !== null;
    },
  };
}
