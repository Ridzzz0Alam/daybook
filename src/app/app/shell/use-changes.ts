"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  CHANGE_ERROR_MESSAGE,
  type ChangeResult,
  DUPLICATE_ERROR_MESSAGE,
  GONE_ERROR_MESSAGE,
  NAME_ERROR_MESSAGE,
  TAG_NAME_ERROR_MESSAGE,
} from "../lists/change-result";
import { useCopy } from "../tasks/store/tasks-provider";
import { useGoTo } from "./app-link";
import { MAIN_CONTENT, useAnnounce, useCloseDrawer } from "./app-shell";

/**
 * What is open in the sidebar: a form in place of a row, or a dialog. Only one at a time. The id of something new is made
 * when its form opens, so saving again after a lost answer cannot add it twice.
 */
export type Editing =
  | { kind: "new-list"; id: string; folderId: string | null }
  | { kind: "new-folder"; id: string }
  | { kind: "rename"; id: string }
  | { kind: "move-list"; id: string }
  | { kind: "delete-folder"; id: string }
  | { kind: "new-column"; id: string }
  | { kind: "delete-column"; id: string }
  | { kind: "new-tag"; id: string }
  | { kind: "delete-tag"; id: string };

const MESSAGES = {
  saved: null,
  duplicate: DUPLICATE_ERROR_MESSAGE,
  not_found: GONE_ERROR_MESSAGE,
  failed: CHANGE_ERROR_MESSAGE,
};

/** The ids of the "New list" and "New tag" buttons, which are always there to take the focus. */
export const NEW_LIST = "new-list";
export const NEW_TAG = "new-tag";

/** What is different for changes to tags: which name is refused, and the button that takes the focus. */
const FOR = {
  lists: { invalid: NAME_ERROR_MESSAGE, button: NEW_LIST },
  tags: { invalid: TAG_NAME_ERROR_MESSAGE, button: NEW_TAG },
};

/**
 * Runs one change at a time, and keeps track of what is open, what went wrong and where the focus goes next. The button
 * with the id `fallbackId` takes the focus when what should have it is gone.
 */
export function useChanges(kind: keyof typeof FOR = "lists", fallbackId = FOR[kind].button) {
  const { invalid } = FOR[kind];
  const [editing, setEditing] = useState<Editing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const focusNext = useRef<string | null>(null);
  const router = useRouter();
  const goTo = useGoTo();
  const hasCopy = useCopy() !== null;
  const closeDrawer = useCloseDrawer();
  const announce = useAnnounce();

  // Rows and forms replace each other, which would drop the focus. It moves once the new rows are on the page.
  useEffect(() => {
    if (busy || !focusNext.current) return;
    (document.getElementById(focusNext.current) ?? document.getElementById(fallbackId))?.focus();
    focusNext.current = null;
  }, [busy, editing, fallbackId]);

  function open(next: Editing) {
    if (busy) return;
    setError(null);
    setEditing(next);
  }

  function close(focusId: string) {
    focusNext.current = focusId;
    setError(null);
    setEditing(null);
  }

  /**
   * With `goTo`, a saved change opens that page and the focus goes there. `focusId` is then for when it was not saved.
   * With `refresh`, the lists are read again after that: for an action that does not do so itself. The copy on the
   * device needs no refresh.
   */
  function run(
    change: () => Promise<ChangeResult>,
    done: { announce: string; focusId: string; goTo?: string; refresh?: boolean },
  ) {
    if (busy) return;
    setError(null);
    announce("");
    // The refreshed lists and this state show together, when the transition ends.
    startTransition(async () => {
      let result: ChangeResult | "failed";
      try {
        result = await change();
      } catch (thrown) {
        // The action redirects to `/` when the session has ended; that arrives here as an error for Next.js.
        unstable_rethrow(thrown);
        result = "failed";
      }
      startTransition(() => {
        setError(result === "invalid" ? invalid : MESSAGES[result]);
        // The form stays open for another try, unless what it is about is gone: its row, and so the form, is too.
        if (result === "invalid" || result === "duplicate" || result === "failed") return;
        focusNext.current = done.focusId;
        setEditing(null);
        if (result === "saved") {
          announce(done.announce);
          if (done.goTo) {
            focusNext.current = MAIN_CONTENT;
            // For a change made on a page that is left now. In the drawer this does nothing yet, and the effect does it.
            document.getElementById(MAIN_CONTENT)?.focus();
            closeDrawer();
            goTo(done.goTo);
          }
        }
        if (done.refresh && !hasCopy) router.refresh();
      });
    });
  }

  return { editing, error, busy, open, close, run };
}
