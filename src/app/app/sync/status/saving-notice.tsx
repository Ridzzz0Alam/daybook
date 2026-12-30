"use client";

import { type ReactNode, useEffect, useState } from "react";
import type { GateProblem } from "../../actions/action-gate";
import { busyStyle, secondaryButton } from "../../shell/styles";
import { useGateView, useTasks } from "../../tasks/store/tasks-provider";
import { SLOW_MS } from "./sync-status";

const MESSAGES: Record<GateProblem, string> = {
  storage:
    "Daybook cannot keep your tasks on this device, so you can only read them here. Allow this site to store data, or free some space, and try again.",
  unreachable: "Your last change was not saved: your tasks could not be loaded onto this device. Check your connection and try again.",
  signed_out: "Your last change was not saved, because you were signed out.",
  update_needed: "Your last change was not saved, because Daybook needs an update.",
  other_user: "Your last change was not saved, because someone else signed in in this browser.",
};

const RELOAD = { label: "Load again", act: () => window.location.reload() };

const WAYS_ON: Partial<Record<GateProblem, { label: string; act: () => void }>> = {
  signed_out: { label: "Sign in", act: () => window.location.replace("/") },
  update_needed: { ...RELOAD, label: "Update now" },
  other_user: RELOAD,
};

/**
 * Says that changes cannot be saved because there is no copy on the device, or not yet (`ui.md` 8). What was not saved says so in its own place
 * too. Closing the page would lose what still waits, so the browser asks first.
 */
export function SavingNotice() {
  const { gate } = useTasks();
  const { heldSince, problem, hasRefused, isTrying } = useGateView();
  const [slow, setSlow] = useState<number | null>(null);

  useEffect(() => {
    if (heldSince === null) return;
    const timer = setTimeout(() => setSlow(heldSince), SLOW_MS);
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [heldSince]);

  // Without the storage nothing can be changed, so the user should know before they try.
  if (problem && (hasRefused || problem === "storage")) {
    const { label, act } = WAYS_ON[problem] ?? { label: "Try again", act: () => void (gate.tryAgain() || window.location.reload()) };
    return (
      <Notice role="alert" className="bg-danger-bg text-danger-ink">
        <p className="min-w-0 flex-1 basis-60">{MESSAGES[problem]}</p>
        <button
          type="button"
          onClick={act}
          aria-disabled={isTrying ? "true" : undefined}
          aria-busy={isTrying ? "true" : undefined}
          className={`${secondaryButton} text-ink-primary ${busyStyle}`}
        >
          {label}
        </button>
      </Notice>
    );
  }
  if (heldSince === null || slow !== heldSince) return null;
  return (
    <Notice role="status" className="bg-surface-canvas text-ink-secondary">
      <p>Not saved yet: your tasks are still being loaded onto this device. Keep this page open.</p>
    </Notice>
  );
}

function Notice({ role, className, children }: { role: "alert" | "status"; className: string; children: ReactNode }) {
  return (
    <div role={role} className={`mx-4 mt-4 flex flex-wrap items-center gap-3 rounded-lg px-3 py-2 text-sm ${className}`}>
      {children}
    </div>
  );
}
