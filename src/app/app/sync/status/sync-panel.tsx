"use client";

import { type ReactNode, useId, useRef, useState } from "react";
import { momentText } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import { CloseIcon } from "../../shell/icons";
import { Modal } from "../../shell/modal";
import { busyStyle, focusRing, secondaryButton } from "../../shell/styles";
import type { Problem } from "../device-db";
import { useDevice, useDeviceView, useIsOnline } from "../sync-provider";
import { CopyButton } from "./copy-button";
import { reasonText, summaryOf, titleOf, typedIn } from "./sync-status";

/** What is saved and what is not, and what the user can do about it (`ui.md` 2). */
export function SyncPanel({ onClose }: { onClose: () => void }) {
  const id = useId();
  const device = useDevice();
  const view = useDeviceView();
  const isOnline = useIsOnline();
  const dates = useDates();
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [isBusy, setBusy] = useState(false);

  const summary = view && summaryOf(view, isOnline);
  const problems = view ? [...view.problems].sort((a, b) => b.at - a.at) : [];

  async function tryNow() {
    if (isBusy) return;
    setBusy(true);
    await device?.sync().catch(reportError);
    setBusy(false);
  }

  async function dismiss(problem: Problem) {
    const index = problems.indexOf(problem);
    const next = problems[index + 1] ?? problems[index - 1];
    // Before it goes, so that the focus is never lost.
    const card = next && list.current?.querySelector<HTMLElement>(`[data-problem="${next.change.id}"]`);
    (card ?? heading.current)?.focus();
    await device?.dismissProblem(problem.change.id).catch(reportError);
  }

  return (
    <Modal labelledBy={`${id}-title`} initialFocus={heading} onClose={onClose} className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto p-4 pl-6">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h2 ref={heading} id={`${id}-title`} tabIndex={-1} className="text-base font-semibold outline-none">
          Sync
        </h2>
        <button type="button" aria-label="Close" onClick={onClose} className={`flex size-11 items-center justify-center rounded-lg hover:bg-surface-hover ${focusRing}`}>
          <CloseIcon />
        </button>
      </div>
      <div className="space-y-4 pr-2 pb-2 text-sm">
        <div role="status" className="space-y-1">
          {summary?.lines.map((line) => <p key={line}>{line}</p>)}
        </div>
        {/* Both let the browser warn of text in a field that could not be saved. */}
        {summary?.action === "sign_in" ? (
          <button type="button" onClick={() => window.location.replace("/")} className={secondaryButton}>
            Sign in
          </button>
        ) : null}
        {summary?.action === "update" ? (
          <button type="button" onClick={() => window.location.reload()} className={secondaryButton}>
            Update now
          </button>
        ) : null}
        {problems.length > 0 ? (
          <section aria-labelledby={`${id}-problems`}>
            <h3 id={`${id}-problems`} className="font-medium">
              {problems.length === 1 ? "1 problem" : `${problems.length} problems`}
            </h3>
            <ul ref={list} className="mt-2 space-y-2">
              {problems.map((problem) => (
                <ProblemCard key={problem.change.id} problem={problem} onDismiss={() => void dismiss(problem)} />
              ))}
            </ul>
          </section>
        ) : null}
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
          <p className="text-ink-secondary">
            {view?.syncedAt ? `Last updated ${momentText(new Date(view.syncedAt), dates)}` : "Not updated yet"}
          </p>
          {summary?.action === "try_now" ? (
            <button type="button" onClick={() => void tryNow()} aria-disabled={isBusy ? "true" : undefined} aria-busy={isBusy ? "true" : undefined} className={`${secondaryButton} ${busyStyle}`}>
              Try now
            </button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

function ProblemCard({ problem, onDismiss }: { problem: Problem; onDismiss: () => void }): ReactNode {
  const typed = typedIn(problem.change);
  const title = titleOf(problem);
  return (
    <li data-problem={problem.change.id} tabIndex={-1} aria-label={title} className={`rounded-lg border border-border-control bg-surface-canvas p-3 ${focusRing}`}>
      <p className="font-medium break-words">{title}</p>
      <p className="mt-1">Not saved: {reasonText(problem)}</p>
      {typed ? <p className="mt-1 max-h-40 overflow-y-auto break-words whitespace-pre-wrap text-ink-secondary">Your text: “{typed}”</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {typed ? <CopyButton text={typed} /> : null}
        <button type="button" onClick={onDismiss} className={secondaryButton}>
          Dismiss
        </button>
      </div>
    </li>
  );
}
