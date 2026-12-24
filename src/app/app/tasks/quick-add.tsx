"use client";

import { type Ref, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { isTitle } from "@/modules/tasks/domain/text-rules";
import type { TypedDate } from "../dates/typed-date";
import { useTypedDate } from "../dates/use-typed-date";
import { CalendarIcon, CloseIcon } from "../shell/icons";
import { focusRing, secondaryButton } from "../shell/styles";

export const TITLE_ERROR_MESSAGE = "Title must be between 1 and 500 characters.";

const typedIn = (data: FormData) => String(data.get("title") ?? "");

/**
 * A field that adds a task with Enter, and is then ready for the next one. It can be used before the page is ready: React
 * keeps a submit until then because the form has an `action`, and the effect takes over what was only typed.
 */
export function QuickAdd({
  label,
  placeholder,
  findsDates = false,
  onAdd,
  ref,
}: {
  label: string;
  placeholder: string;
  /** Whether a date in the title becomes the due date. Not for subtasks, which have none. */
  findsDates?: boolean;
  /** `text` is all that was typed, also with a `date`. */
  onAdd: (text: string, date: TypedDate | null) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const { text, date, status, dateIn, change, dismiss, clear } = useTypedDate(findsDates);
  const [error, setError] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const takeOver = useEffectEvent(() => {
    const typed = form.current ? typedIn(new FormData(form.current)) : "";
    if (typed) change(typed);
  });
  useLayoutEffect(() => takeOver(), []);

  function add(entered: string, found: TypedDate | null) {
    const typed = entered.trim();
    if (!isTitle(typed)) {
      setError(true);
      return;
    }
    setError(false);
    clear();
    onAdd(typed, found);
  }

  return (
    <form
      ref={form}
      noValidate
      // Only for a submit from before the page was ready: `onSubmit` handles every other one, at once.
      action={(data) => add(typedIn(data), dateIn(typedIn(data)))}
      onReset={(event) => event.preventDefault()}
      onSubmit={(event) => {
        event.preventDefault();
        add(text, date);
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {/* The date is below the field, but comes before "Add" for the Tab key. */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2">
        <input
          ref={ref}
          id={id}
          name="title"
          value={text}
          onChange={(event) => change(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`h-11 min-w-0 rounded-lg border bg-surface-card px-3 text-base placeholder:text-ink-muted lg:text-sm ${focusRing} ${
            error ? "border-danger-border" : "border-border-control"
          }`}
        />
        {date ? (
          <RecognisedDate
            date={date}
            onDismiss={() => {
              document.getElementById(id)?.focus();
              dismiss();
            }}
          />
        ) : null}
        <button type="submit" className={`${secondaryButton} col-start-2 row-start-1 lg:h-11`}>
          Add
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-danger-ink">
          {TITLE_ERROR_MESSAGE}
        </p>
      ) : null}
      {findsDates ? (
        <p role="status" className="sr-only">
          {status}
        </p>
      ) : null}
    </form>
  );
}

function RecognisedDate({ date: { phrase, fullText }, onDismiss }: { date: TypedDate; onDismiss: () => void }) {
  return (
    <div className="col-span-2 row-start-2 mt-2 flex max-w-full items-center gap-2 justify-self-start rounded-lg bg-priority-low-bg pl-3 text-sm text-priority-low-ink">
      <CalendarIcon />
      <p className="min-w-0 py-1 break-words">
        “{phrase}” <span aria-hidden="true">→</span> {fullText}
      </p>
      <button
        type="button"
        aria-label={`Keep “${phrase}” as text`}
        onClick={onDismiss}
        className={`flex size-11 shrink-0 items-center justify-center rounded-lg lg:size-9 ${focusRing}`}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
