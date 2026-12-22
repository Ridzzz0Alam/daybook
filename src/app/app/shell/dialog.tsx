"use client";

import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { busyStyle, dangerButton, primaryButton, secondaryButton } from "./styles";

/**
 * A modal question with "Cancel" and one action. The browser's `<dialog>` keeps the focus inside, and gives it back to
 * where it was. It opens on "Cancel", so that an Enter too many does nothing.
 */
export function Dialog({
  title,
  children,
  action,
  danger = false,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  action: string;
  danger?: boolean;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    cancel.current?.focus();
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The drawer around it closes on Escape too, and must not.
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface-card p-6 text-ink-primary shadow-xl backdrop:bg-black/50"
    >
      <h2 id={`${id}-title`} className="text-base font-semibold break-words">
        {title}
      </h2>
      <div id={`${id}-text`} className="mt-2 text-sm leading-6 text-ink-secondary">
        {children}
      </div>
      {error ? (
        <p role="alert" className="mt-4 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex justify-end gap-2">
        <button ref={cancel} type="button" onClick={onClose} className={secondaryButton}>
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          aria-disabled={busy ? "true" : undefined}
          aria-busy={busy ? "true" : undefined}
          className={`${danger ? dangerButton : primaryButton} ${busyStyle}`}
        >
          {action}
        </button>
      </div>
    </dialog>
  );
}
