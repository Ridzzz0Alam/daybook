"use client";

import { useRef, useState } from "react";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { Tag } from "@/modules/tags/domain/tags";
import { isTagName } from "@/modules/tags/domain/tag-name";
import {
  CHANGE_ERROR_MESSAGE,
  DUPLICATE_ERROR_MESSAGE,
  GONE_ERROR_MESSAGE,
  TAG_NAME_ERROR_MESSAGE,
} from "../lists/change-result";
import { waitingFor } from "../tasks/store/task-state";
import { useActions, useTasks } from "../tasks/store/tasks-provider";

const MESSAGES = {
  invalid: TAG_NAME_ERROR_MESSAGE,
  duplicate: DUPLICATE_ERROR_MESSAGE,
  not_found: GONE_ERROR_MESSAGE,
  failed: CHANGE_ERROR_MESSAGE,
};

/** Makes a tag without leaving the task. The sidebar and the rows get it from the refreshed page. */
export function useNewTag() {
  const { save } = useTasks();
  const actions = useActions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The last one tried. The same name keeps its id, so trying again after a lost answer does not say "duplicate". */
  const last = useRef<Tag | null>(null);

  async function create(name: string): Promise<Tag | undefined> {
    if (busy) return undefined;
    if (!isTagName(name)) {
      setError(TAG_NAME_ERROR_MESSAGE);
      return undefined;
    }
    const tag = last.current?.name === name ? last.current : { id: uuidv7(), name };
    last.current = tag;
    setError(null);
    setBusy(true);
    const outcome = await save(waitingFor(tag.id), async () => ({ status: await actions.addTag(tag) }));
    setBusy(false);
    if (outcome === "saved") {
      last.current = null;
      return tag;
    }
    setError(MESSAGES[outcome === "out_of_date" ? "failed" : outcome]);
    return undefined;
  }

  return { busy, error, create, clearError: () => setError(null) };
}
