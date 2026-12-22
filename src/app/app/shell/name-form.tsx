"use client";

import { useEffect, useId, useRef, useState } from "react";
import { busyStyle, focusRing, primaryButton, secondaryButton } from "./styles";

/** An inline form for the name of a list or folder. What the user typed stays when it is refused. */
export function NameForm({
  label,
  initialName = "",
  error,
  busy,
  onSave,
  onCancel,
}: {
  label: string;
  initialName?: string;
  error: string | null;
  busy: boolean;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initialName);

  useEffect(() => {
    input.current?.select();
  }, []);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSave(name);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onCancel();
      }}
      className="space-y-2 px-1 py-1"
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        ref={input}
        id={id}
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder={label}
        autoComplete="off"
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`h-11 w-full rounded-lg border bg-surface-card px-3 text-base placeholder:text-ink-muted lg:h-10 lg:text-sm ${focusRing} ${
          error ? "border-danger-border" : "border-border-control"
        }`}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="submit"
          aria-disabled={busy ? "true" : undefined}
          aria-busy={busy ? "true" : undefined}
          className={`${primaryButton} ${busyStyle}`}
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={onCancel} className={secondaryButton}>
          Cancel
        </button>
      </div>
    </form>
  );
}
