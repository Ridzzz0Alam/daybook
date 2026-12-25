"use client";

import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import { iconButton } from "../dates/date-field";
import { weekdayText } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import { CloseIcon } from "../shell/icons";
import { secondaryButton } from "../shell/styles";
import type { OpenOccurrence, RuleOutcome, SavedRule } from "../tasks/actions/use-repeat-changes";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import { ChoiceButton } from "./choice-button";
import { fitsRule } from "./new-day";
import { NewRepeat } from "./new-repeat";

/** `one` and `later` are the two answers. */
type Answer = "one" | "later";

/**
 * What the date picker, and dragging in the calendar, ask before they change a repeating task: this date only, or this one and all later ones. If those
 * need another rule, that is shown before it is saved. `onSaved` also comes if the dialog is gone by then.
 */
export function ChangeQuestion({
  titleId,
  occurrence,
  dates,
  changes,
  onSaved,
  onBack,
  onClose,
}: {
  titleId: string;
  occurrence: OpenOccurrence;
  /** The new ones. */
  dates: TaskDates;
  changes: TaskChanges;
  onSaved: (saved: SavedRule) => void;
  /** Goes back to where the dates were typed, if they were. */
  onBack?: () => void;
  onClose: () => void;
}) {
  const context = useDates();
  const id = useId();
  const { task, stored } = occurrence;
  const from = { originalDate: task.occurrenceDate ?? "", dates: task };
  const [step, setStep] = useState<"which" | "rule">("which");
  /** How many moved dates the later ones would lose. */
  const [lost, setLost] = useState<number | "counting" | "failed">("counting");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const isOpen = useRef(false);

  const count = useEffectEvent(async () => {
    const moved = await changes.countMoved(task);
    if (isOpen.current) setLost(moved ?? "failed");
  });
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  useEffect(() => void count(), [attempt]);
  // An Enter too many does nothing on a heading.
  useEffect(() => heading.current?.focus(), [step]);

  async function save(answer: Answer, rule: RepeatRule | null) {
    if (busy) return;
    setBusy(answer);
    setError(null);
    const showError = (message: string) => {
      if (isOpen.current) setError(message);
      return isOpen.current;
    };
    // It may have become the current one meanwhile, or be over.
    const now = await changes.occurrenceNow(task);
    let outcome: RuleOutcome = { status: "failed" };
    if (typeof now === "string") showError(now === "over" ? "That date is no longer open. Nothing was saved." : "Could not save date. Please try again.");
    else if (answer === "one") outcome = await changes.moveOne(now.task, dates, showError);
    else outcome = await changes.moveLater(now.task, dates, rule, showError);
    if (isOpen.current) {
      setBusy(null);
      if (outcome.status !== "failed") onClose();
    }
    if (outcome.status === "saved") onSaved(outcome);
  }

  function chooseLater() {
    if (busy || lost === "counting") return;
    if (lost === "failed") {
      setLost("counting");
      setAttempt(attempt + 1);
    } else if (fitsRule(stored, from, dates, context.timeZone)) void save("later", null);
    else {
      setError(null);
      setStep("rule");
    }
  }

  const [before, after] = [weekdayText(task, context), weekdayText(dates, context)];
  const lostText =
    typeof lost !== "number" || lost === 0
      ? "Completed ones stay."
      : `${lost === 1 ? "1 date that you moved goes" : `${lost} dates that you moved one by one go`} back to the rule.`;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 id={titleId} ref={heading} tabIndex={-1} className="text-base font-semibold outline-none">
          {step === "which" ? "Which dates should change?" : "New repeat"}
        </h2>
        <button type="button" aria-label="Close" onClick={onClose} className={iconButton}>
          <CloseIcon />
        </button>
      </div>
      {step === "rule" ? (
        <NewRepeat
          occurrence={occurrence}
          dates={dates}
          busy={busy !== null}
          error={error}
          onSave={(rule) => void save("later", rule)}
          onBack={() => {
            setError(null);
            setStep("which");
          }}
          onClose={onClose}
        />
      ) : (
        <>
          <div className="text-sm">
            <p className="font-medium break-words">{task.title}</p>
            <p className="text-ink-secondary">
              {before === after ? (
                `${before}, with another start`
              ) : (
                <>
                  {before} <span aria-hidden="true">→</span>
                  <span className="sr-only">to</span> {after}
                </>
              )}
            </p>
          </div>
          <ChoiceButton
            id={`${id}-one`}
            label="Only this one"
            note="The others stay as they are."
            busy={busy === "one"}
            onClick={() => void save("one", null)}
          />
          <ChoiceButton
            id={`${id}-later`}
            label="This and all later ones"
            note={lost === "failed" ? "Could not check the later dates. Please try again." : lostText}
            isWrong={lost === "failed"}
            busy={busy === "later" || lost === "counting"}
            onClick={chooseLater}
          />
          {error ? (
            <p role="alert" className="rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
              {error}
            </p>
          ) : null}
          <div className="flex justify-between gap-2 border-t border-border-hairline pt-4">
            {onBack ? (
              <button type="button" onClick={onBack} className={secondaryButton}>
                Back
              </button>
            ) : null}
            <button type="button" onClick={onClose} className={`${secondaryButton} ml-auto`}>
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  );
}
