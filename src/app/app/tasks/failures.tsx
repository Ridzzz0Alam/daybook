"use client";

import { useRef } from "react";
import { focusRing } from "../shell/styles";
import type { Failure } from "./store/task-store";
import { useTasks } from "./store/tasks-provider";

const button = `inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium underline underline-offset-4 lg:min-h-9 ${focusRing}`;

/** What could not be saved in one part of the page, a line each. */
export function Failures({ failures, scope }: { failures: readonly Failure[]; scope: string }) {
  const { store } = useTasks();
  const box = useRef<HTMLDivElement>(null);

  function dismiss(failure: Failure) {
    // The button is about to go. The focus stays here instead of getting lost.
    box.current?.focus();
    store.dismiss(failure.key);
  }

  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      {failures
        .filter((failure) => failure.scope === scope)
        .map((failure) => (
          <div
            key={failure.key}
            role="alert"
            className="mt-2 flex flex-wrap items-center gap-x-2 rounded-lg bg-danger-bg px-3 py-1 text-sm text-danger-ink"
          >
            <p className="min-w-0 flex-1 basis-48 py-1 break-words">{failure.message}</p>
            {failure.retry ? (
              <button
                type="button"
                onClick={() => {
                  dismiss(failure);
                  failure.retry?.();
                }}
                className={button}
              >
                Try again
              </button>
            ) : null}
            <button type="button" onClick={() => dismiss(failure)} className={button}>
              Dismiss
            </button>
          </div>
        ))}
    </div>
  );
}
