"use client";

import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";

/**
 * A modal `<dialog>`, open as long as it is on the page. The browser keeps the focus inside, and gives it back to where it
 * was. A click beside it does nothing, so that what was typed is not lost.
 */
export function Modal({
  labelledBy,
  describedBy,
  initialFocus,
  onClose,
  className,
  children,
}: {
  labelledBy: string;
  describedBy?: string;
  initialFocus: RefObject<HTMLElement | null>;
  onClose: () => void;
  className: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    initialFocus.current?.focus();
    return () => element?.close();
  }, [initialFocus]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The drawer around it closes on Escape too, and must not.
      onKeyDown={(event) => event.stopPropagation()}
      className={`m-auto rounded-xl bg-surface-card text-ink-primary shadow-xl backdrop:bg-black/50 ${className}`}
    >
      {children}
    </dialog>
  );
}
