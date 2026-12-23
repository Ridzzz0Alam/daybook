"use client";

import { useEffect, useId, useRef, useState } from "react";
import { isSearchText } from "@/modules/tasks/domain/search";
import { CloseIcon } from "../shell/icons";
import { focusRing, primaryButton } from "../shell/styles";

const TYPING_PAUSE_MS = 250;

/**
 * The search field. `query` is the search in the address. It follows what is typed after a short pause, and takes the
 * field with it when it changes in another way, as with Back.
 */
export function SearchForm({
  query,
  onSearch,
}: {
  query: string;
  onSearch: (query: string, how: "typed" | "submitted") => void;
}) {
  const errorId = useId();
  const [text, setText] = useState(query);
  const [seenQuery, setSeenQuery] = useState(query);
  const [sentQuery, setSentQuery] = useState(query);
  const field = useRef<HTMLInputElement>(null);
  const pause = useRef<number | undefined>(undefined);
  const isTooLong = !isSearchText(text);

  if (query !== seenQuery) {
    setSeenQuery(query);
    if (query !== sentQuery) {
      setSentQuery(query);
      setText(query);
    }
  }

  useEffect(() => () => window.clearTimeout(pause.current), []);

  function search(value: string, how: "typed" | "submitted") {
    window.clearTimeout(pause.current);
    if (!isSearchText(value)) return;
    setSentQuery(value.trim());
    onSearch(value.trim(), how);
  }

  function type(value: string) {
    setText(value);
    window.clearTimeout(pause.current);
    pause.current = window.setTimeout(() => search(value, "typed"), TYPING_PAUSE_MS);
  }

  return (
    <form
      role="search"
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        search(text, "submitted");
      }}
    >
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="search-input" className="sr-only">
            Search tasks and notes
          </label>
          <input
            ref={field}
            id="search-input"
            type="search"
            name="q"
            autoFocus
            autoComplete="off"
            placeholder="Search tasks and notes…"
            value={text}
            aria-invalid={isTooLong ? "true" : undefined}
            aria-describedby={isTooLong ? errorId : undefined}
            onChange={(event) => type(event.target.value)}
            className={`h-11 w-full rounded-lg border border-border-control bg-surface-card pr-11 pl-3 text-base sm:text-sm [&::-webkit-search-cancel-button]:hidden ${focusRing}`}
          />
          {text ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setText("");
                search("", "typed");
                field.current?.focus();
              }}
              className={`absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-lg text-ink-secondary hover:text-ink-primary ${focusRing}`}
            >
              <CloseIcon />
            </button>
          ) : null}
        </div>
        <button type="submit" className={`${primaryButton} lg:h-11`}>
          Search
        </button>
      </div>
      {isTooLong ? (
        <p id={errorId} role="alert" className="mt-2 text-sm text-danger-ink">
          Search must be at most 500 characters.
        </p>
      ) : null}
    </form>
  );
}
