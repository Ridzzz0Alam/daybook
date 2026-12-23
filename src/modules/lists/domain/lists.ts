import { z } from "zod";

export type Folder = { id: string; name: string };

export type List = {
  id: string;
  name: string;
  /** `null` when the list is in no folder. */
  folderId: string | null;
  isInbox: boolean;
  view: "list" | "board";
};

/** A column of a list's board. Tasks in none are in the first column, "No column", which is not one of these. */
export type Column = { id: string; listId: string; name: string };

/**
 * Everything the sidebar shows, in the user's order. The Inbox stands apart: it has no place in that order. `columns`
 * has those of every list, because a task can be opened from pages that are not its list's.
 */
export type ListOverview = { inbox: List; folders: Folder[]; lists: List[]; columns: Column[] };

export const INBOX_NAME = "Inbox";

/** The name of a list, folder or column: 1 to 100 characters after trimming. Postgres cannot store the NUL character. */
export const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((name) => !name.includes("\0"));
