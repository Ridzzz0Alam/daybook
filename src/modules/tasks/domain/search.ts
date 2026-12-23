import type { ListedTask } from "./tasks";

/** As long as a title may be. It also keeps every word shorter than the longest one that Postgres accepts. */
const MAX_LENGTH = 500;

export const isSearchText = (text: string) => text.trim().length <= MAX_LENGTH;

/** Whether all words are in the title, or some only in the notes. */
export type SearchMatch = "title" | "notes";

/** `parentTitle` is there for a subtask. */
export type FoundTask = ListedTask & { match: SearchMatch; parentTitle: string | null };

/** The last task of a page. */
export type SearchCursor = { match: SearchMatch; id: string };

export type SearchPage = { tasks: FoundTask[]; next: SearchCursor | null };

/**
 * What the user typed, as text for `to_tsquery`: tasks with words that begin with each of these. ASCII punctuation
 * becomes spaces, as in the `search` column (`db/schema.ts`), so nothing is an operator. Words that it joined stay in one
 * pair of quotes: "milk/eggs" finds them next to each other. `null` if there are no words.
 */
export function toTsQuery(text: string, where: "anywhere" | "title"): string | null {
  // Postgres cannot take the NUL character, and no task contains it.
  const words = text
    .split(/[\s\0]+/)
    .map((word) => word.replace(/[!-/:-@[-`{-~]+/g, " ").trim())
    .filter(Boolean);
  if (words.length === 0) return null;
  const suffix = where === "title" ? ":*A" : ":*";
  return words.map((word) => `'${word}'${suffix}`).join(" & ");
}
