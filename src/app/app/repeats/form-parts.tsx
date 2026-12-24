import type { ReactNode } from "react";
import { focusRing } from "../shell/styles";

export const field = `h-11 min-w-0 rounded-lg border bg-surface-card px-2 text-base lg:h-10 lg:px-3 lg:text-sm ${focusRing}`;
export const select = `${field} w-full border-border-control pr-1`;

/** A name on the left and its fields beside it. `htmlFor` is the first of them; a group has a name of its own. */
export function Line({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  const style = "w-20 shrink-0 pt-3 text-sm font-medium lg:pt-2.5";
  return (
    <div className="flex items-start gap-2">
      {htmlFor ? (
        <label htmlFor={htmlFor} className={style}>
          {label}
        </label>
      ) : (
        <span aria-hidden="true" className={style}>
          {label}
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-2">{children}</div>
    </div>
  );
}

/** A whole number to type. What is wrong with it is said by `FieldError`, at the end of its line. */
export function NumberField({
  id,
  label,
  value,
  error,
  note,
  onChange,
}: {
  id: string;
  label?: string;
  value: string;
  error: string | undefined;
  /** The id of a text about it. */
  note?: string;
  onChange: (value: string) => void;
}) {
  const describedBy = [error && `${id}-error`, note].filter(Boolean).join(" ");
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-invalid={error ? "true" : undefined}
      aria-describedby={describedBy || undefined}
      className={`${field} w-16 shrink-0 text-center tabular-nums ${error ? "border-danger-border" : "border-border-control"}`}
    />
  );
}

export function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} role="alert" className="text-sm text-danger-ink">
      {message}
    </p>
  );
}

export const Note = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} className="text-xs text-ink-secondary">
    {children}
  </p>
);
