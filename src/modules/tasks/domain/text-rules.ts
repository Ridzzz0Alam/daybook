// Without Zod, so that a browser can check a text before sending it and does not need to load a library for that.

// Postgres cannot store the NUL character.
const withoutNul = (value: string) => !value.includes("\0");

/** A title that was trimmed. */
export const isTitle = (title: string) => title.length >= 1 && title.length <= 500 && withoutNul(title);

export const isNotes = (notes: string) => notes.length <= 20_000 && withoutNul(notes);
