"use client";

import { type ReactNode, type Ref, useId } from "react";
import type { TypedDate } from "../dates/typed-date";
import type { useTypedDate } from "../dates/use-typed-date";
import { CalendarIcon, CloseIcon } from "../shell/icons";
import { focusRing } from "../shell/styles";

export const TITLE_ERROR_MESSAGE = "Title must be between 1 and 500 characters.";

/** The field for the title of a new task, with the date that is recognised in it. The form around it has the state. */
export function TitleField({
  label,
  placeholder,
  field: { text, date, status, change, dismiss },
  findsDates,
  hasError,
  action,
  ref,
}: {
  label: string;
  placeholder: string;
  field: ReturnType<typeof useTypedDate>;
  findsDates: boolean;
  hasError: boolean;
  /** A button beside the field. */
  action?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {/* The date is below the field, but comes before the button for the Tab key. */}
      <div className={`grid gap-x-2 ${action ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)]"}`}>
        <input
          ref={ref}
          id={id}
          name="title"
          value={text}
          onChange={(event) => change(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={hasError ? "true" : undefined}
          aria-describedby={hasError ? `${id}-error` : undefined}
          className={`h-11 min-w-0 rounded-lg border bg-surface-card px-3 text-base placeholder:text-ink-muted lg:text-sm ${focusRing} ${
            hasError ? "border-danger-border" : "border-border-control"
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
        {action}
      </div>
      {hasError ? (
        <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-danger-ink">
          {TITLE_ERROR_MESSAGE}
        </p>
      ) : null}
      {findsDates ? (
        <p role="status" className="sr-only">
          {status}
        </p>
      ) : null}
    </>
  );
}

function RecognisedDate({ date: { phrase, fullText }, onDismiss }: { date: TypedDate; onDismiss: () => void }) {
  return (
    <div className="col-span-full row-start-2 mt-2 flex max-w-full items-center gap-2 justify-self-start rounded-lg bg-priority-low-bg pl-3 text-sm text-priority-low-ink">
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
