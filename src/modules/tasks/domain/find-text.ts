import type { SearchMatch } from "./search";

/** Words without capital letters and accents. ASCII punctuation ends a word, as in the `search` column (`db/schema.ts`). */
const wordsOf = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/\p{Mn}+/gu, "")
    .toLowerCase()
    .replace(/[!-/:-@[-`{-~]+/g, " ")
    .split(/[\s\0]+/)
    .filter(Boolean);

/** Whether the words are next to each other in `text`, each as the beginning of a word. */
const hasPhrase = (text: string[], phrase: string[]): boolean =>
  text.some((_, start) => phrase.every((word, index) => text[start + index]?.startsWith(word)));

/**
 * The search on the device: it finds what `toTsQuery` finds in the database, for whole words and their beginnings. The database splits
 * text without spaces and some symbols in its own way, so there the two can differ. Gives nothing if there are no words to look for.
 */
export function textFinder(query: string): ((task: { title: string; notes: string }) => SearchMatch | null) | null {
  // What was typed without a space stays together: "milk/eggs".
  const phrases = query.split(/[\s\0]+/).map(wordsOf).filter((phrase) => phrase.length > 0);
  if (phrases.length === 0) return null;
  return ({ title, notes }) => {
    const inTitle = wordsOf(title);
    const missing = phrases.filter((phrase) => !hasPhrase(inTitle, phrase));
    if (missing.length === 0) return "title";
    const inNotes = wordsOf(notes);
    return missing.every((phrase) => hasPhrase(inNotes, phrase)) ? "notes" : null;
  };
}
