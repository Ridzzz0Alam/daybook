"use client";

import { CloseIcon } from "../shell/icons";
import { focusRing } from "../shell/styles";

export const iconButton = `flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-hover hover:text-ink-primary lg:size-10 ${focusRing}`;

/**
 * A date or a time to type in the date picker, with a button to take it away if that is possible. It asks for no special
 * keyboard: the one for numbers on an iPhone has no ":" and no "-".
 */
export function DateField({
  id,
  label,
  placeholder,
  value,
  error,
  note,
  onChange,
  remove,
  isStacked = false,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  error: string | undefined;
  /** What the text means, below the field. */
  note?: string;
  onChange: (value: string) => void;
  remove?: { label: string; onClick: () => void };
  /** The label is above the field, not beside it. */
  isStacked?: boolean;
}) {
  const describedBy = [error && `${id}-error`, note && `${id}-note`].filter(Boolean).join(" ");
  return (
    <div>
      <div className={`flex gap-x-2 gap-y-1 ${isStacked ? "flex-col" : "items-center"}`}>
        <label htmlFor={id} className="w-20 shrink-0 text-sm font-medium">
          {label}
        </label>
        <input
          id={id}
          type="text"
          autoComplete="off"
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy || undefined}
          className={`h-11 w-full min-w-0 rounded-lg border bg-surface-card px-3 text-base placeholder:text-ink-muted lg:h-10 lg:text-sm ${focusRing} ${error ? "border-danger-border" : "border-border-control"}`}
        />
        {remove ? (
          <button type="button" aria-label={remove.label} onClick={remove.onClick} className={iconButton}>
            <CloseIcon />
          </button>
        ) : null}
      </div>
      {note ? (
        <p id={`${id}-note`} className="mt-1 text-sm text-ink-secondary">
          {note}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}
