import type { TaskDates } from "@/modules/tasks/domain/schedule";
import { findPhrase } from "@/modules/tasks/domain/phrases/phrases";
import { isTitle } from "@/modules/tasks/domain/text-rules";
import { type DateContext, weekdayText } from "./date-text";

/** The date that is recognised in the title of a new task. */
export type TypedDate = {
  /** The words for it, as they were typed. */
  phrase: string;
  /** The title without them. */
  title: string;
  dates: TaskDates;
  /** The date in full, for the field, and short, for the message after saving. */
  fullText: string;
  shortText: string;
};

/** The words alone, with a space on both sides of each, so that "may" is not found in "maybe". */
const wordsOf = (phrase: string) => ` ${phrase.toLowerCase().split(/[\s,]+/).join(" ")} `;

/**
 * The date in `text`, a title as it is typed. `dismissed` has the phrases that the user wants to keep as text: those words,
 * or some of them, are not a date again. With more words around them they are another phrase. Only the last phrase in a
 * title counts, so when that one is dismissed, an earlier one does not take its place.
 */
export function findTypedDate(text: string, dismissed: readonly string[], context: DateContext): TypedDate | null {
  // A text that is too long cannot be saved, and "Keep as text" could not put it back.
  const found = isTitle(text.trim()) ? findPhrase(text, context) : null;
  if (!found || found.rule) return null;
  const { start, end, title, dates } = found;
  const phrase = text.slice(start, end);
  if (dismissed.some((other) => wordsOf(other).includes(wordsOf(phrase)))) return null;
  return {
    phrase,
    title,
    dates,
    fullText: weekdayText(dates, context, true),
    shortText: weekdayText(dates, context),
  };
}
