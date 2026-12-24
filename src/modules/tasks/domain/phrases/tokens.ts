/** A word in lower case, or the punctuation right after one. `start` and `end` are places in the original text. */
export type Token = { text: string; start: number; end: number; isPunctuation: boolean };

const PUNCTUATION = ",.;:!?";

/**
 * Words are what is between spaces. Only punctuation at the end is taken off, so "tomorrow's", "(tomorrow)" and
 * "9:00-10:00" stay whole, and are not the words that the parser knows.
 */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const match of text.matchAll(/\S+/g)) {
    const start = match.index;
    const end = start + match[0].length;
    let wordEnd = end;
    while (wordEnd > start && PUNCTUATION.includes(text[wordEnd - 1])) wordEnd--;
    if (wordEnd > start) tokens.push({ text: text.slice(start, wordEnd).toLowerCase(), start, end: wordEnd, isPunctuation: false });
    if (end > wordEnd) tokens.push({ text: text.slice(wordEnd, end), start: wordEnd, end, isPunctuation: true });
  }
  return tokens;
}
