"use client";

import { useId, useRef, useState } from "react";
import { authClient } from "@/modules/auth/client";
import { leavePage } from "../sync/account/account";
import { settle } from "../sync/account/settle";
import { signOut, type SignOutEnd } from "../sync/account/sign-out";
import { changesText, countUnsent } from "../sync/status/sync-status";
import { useDeviceView, useLacksConnection, useSyncHolder } from "../sync/sync-provider";
import { useTasks } from "../tasks/store/tasks-provider";
import { Dialog } from "./dialog";
import { NeedsConnection } from "./needs-connection";
import { busyStyle, sidebarRow } from "./styles";

const FAILED = "Could not sign out. Please try again.";

const MESSAGES: Record<Exclude<SignOutEnd, "left" | "cancelled">, string> = {
  failed: FAILED,
  other_tab: "Another tab is signing out.",
  unsaved_text: "Some text is not saved yet. Save it or take it out, then sign out again.",
  new_problem: "A change could not be saved. Look at the problem above, then sign out again.",
};

async function endSession(): Promise<boolean> {
  const { error } = await authClient.signOut();
  return !error;
}

type Question = { count: number; answer: (isAgreed: boolean) => void };

export function SignOutButton() {
  const id = useId();
  const { store, actionSwitch } = useTasks();
  const holder = useSyncHolder();
  const view = useDeviceView();
  const lacksConnection = useLacksConnection();
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const isRunning = useRef(false);

  const confirmLoss = async (count: number) => {
    const { promise, resolve } = Promise.withResolvers<boolean>();
    setQuestion({ count, answer: resolve });
    const isAgreed = await promise;
    setQuestion(null);
    return isAgreed;
  };

  /** The copy may hold changes of an earlier visit, so it has to be open before anybody can say that nothing waits. */
  async function leave(): Promise<SignOutEnd> {
    if (!holder.get().isOn) return (await endSession()) ? "left" : "failed";
    if (!(await holder.opened())) return "failed";
    const { userId, device } = holder.get();
    if (!userId) return "failed";
    return signOut(userId, device, { settle: () => settle({ store, actionSwitch }), confirmLoss, endSession });
  }

  async function handleSignOut() {
    if (isRunning.current || lacksConnection) return;
    isRunning.current = true;
    setBusy(true);
    setError(null);
    const end = await leave().catch(() => "failed" as const);
    if (end === "left") return holder.get().isOn ? leavePage("/") : window.location.replace("/");
    isRunning.current = false;
    setBusy(false);
    if (end !== "cancelled") setError(MESSAGES[end]);
  }

  const waiting = view ? countUnsent(view) : 0;
  const busyText = waiting > 0 ? `Saving ${changesText(waiting)}…` : "Signing out…";
  return (
    <>
      {error ? (
        <p role="alert" className="my-1 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => void handleSignOut()}
        aria-disabled={isBusy || lacksConnection ? "true" : undefined}
        aria-busy={isBusy ? "true" : undefined}
        aria-describedby={lacksConnection ? `${id}-connection` : undefined}
        className={`${sidebarRow} ${lacksConnection ? "text-ink-secondary" : "hover:bg-surface-hover"} ${busyStyle}`}
      >
        {isBusy ? busyText : "Sign out"}
      </button>
      {lacksConnection ? <NeedsConnection id={`${id}-connection`} className="px-3 pb-2" /> : null}
      {question ? (
        <Dialog
          title={question.count === 1 ? "1 change is not saved yet" : `${question.count} changes are not saved yet`}
          action="Sign out and lose them"
          danger
          busy={false}
          error={null}
          onConfirm={() => question.answer(true)}
          onClose={() => question.answer(false)}
        >
          They are only on this device. If you sign out now, they are lost.
        </Dialog>
      ) : null}
    </>
  );
}
