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
 * What the user typed, as text for `to_tsquery`: tasks with words that begin with each of these. Every word is quoted,
 * so nothing in it is an operator. Postgres leaves out a word that is only punctuation. `null` if there are no words.
 */
export function toTsQuery(text: string, where: "anywhere" | "title"): string | null {
  // Postgres cannot take the NUL character, and no task contains it.
  const words = text.split(/[\s\0]+/).filter(Boolean);
  if (words.length === 0) return null;
  const suffix = where === "title" ? ":*A" : ":*";
  return words.map((word) => `'${word.replaceAll("\\", "\\\\").replaceAll("'", "''")}'${suffix}`).join(" & ");
}
