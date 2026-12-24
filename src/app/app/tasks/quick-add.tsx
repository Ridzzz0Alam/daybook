"use client";

import { type Ref, useId, useLayoutEffect, useRef, useState } from "react";
import { isTitle } from "@/modules/tasks/domain/text-rules";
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
  onAdd,
  ref,
}: {
  label: string;
  placeholder: string;
  onAdd: (title: string) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useLayoutEffect(() => {
    if (form.current) setText(typedIn(new FormData(form.current)));
  }, []);

  function add(typed: string) {
    const title = typed.trim();
    if (!isTitle(title)) {
      setError(true);
      return;
    }
    setError(false);
    setText("");
    onAdd(title);
  }

  return (
    <form
      ref={form}
      noValidate
      // Only for a submit from before the page was ready: `onSubmit` handles every other one, at once.
      action={(data) => add(typedIn(data))}
      onReset={(event) => event.preventDefault()}
      onSubmit={(event) => {
        event.preventDefault();
        add(text);
      }}
    >
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          ref={ref}
          id={id}
          name="title"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`h-11 min-w-0 flex-1 rounded-lg border bg-surface-card px-3 text-base placeholder:text-ink-muted lg:text-sm ${focusRing} ${
            error ? "border-danger-border" : "border-border-control"
          }`}
        />
        <button type="submit" className={`${secondaryButton} lg:h-11`}>
          Add
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-danger-ink">
          {TITLE_ERROR_MESSAGE}
        </p>
      ) : null}
    </form>
  );
}
