"use client";

import { useState } from "react";
import { currentMinute } from "./clock";
import { useDates } from "./dates-provider";
import { findTypedDate } from "./typed-date";
import { usePausedStatus } from "./use-paused-status";

/** The text of a field that adds a task and, if `isOn`, the date that is recognised in it. */
export function useTypedDate(isOn: boolean) {
  const context = useDates();
  const { status, say, sayAfterPause } = usePausedStatus();
  const [text, setText] = useState("");
  const [dismissed, setDismissed] = useState<readonly string[]>([]);
  const date = isOn ? findTypedDate(text, dismissed, context) : null;
  /** For events. In the first one, `context` may still have the time of the server. */
  const findNow = (typed: string, without: readonly string[]) =>
    isOn ? findTypedDate(typed, without, { ...context, now: new Date(currentMinute()) }) : null;

  return {
    text,
    date,
    status,
    /** The date in a text that was not typed into the field while it was watched. */
    dateIn: (typed: string) => findNow(typed, []),
    change(typed: string) {
      const without = typed.trim() === "" ? [] : dismissed;
      setText(typed);
      setDismissed(without);
      const next = findNow(typed, without);
      const what = next?.rule ? "Repeat detected: " + next.fullText.charAt(0).toLowerCase() + next.fullText.slice(1) : `Date detected: ${next?.fullText}`;
      sayAfterPause(next ? `${what}. To keep it as text, press Tab, then Enter.` : "");
    },
    /** Keeps the words as text, for as long as the field is not empty. */
    dismiss() {
      if (!date) return;
      setDismissed([...dismissed, date.phrase]);
      say("Kept as text.");
    },
    clear() {
      setText("");
      setDismissed([]);
      say("");
    },
  };
}
