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

/** Everything the sidebar shows, in the user's order. The Inbox stands apart: it has no place in that order. */
export type ListOverview = { inbox: List; folders: Folder[]; lists: List[] };

export const INBOX_NAME = "Inbox";

/** The name of a list or folder: 1 to 100 characters after trimming. Postgres cannot store the NUL character. */
export const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((name) => !name.includes("\0"));
