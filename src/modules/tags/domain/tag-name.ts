/** Without Zod, so that the browser can use these too. The app shows a `#` before every tag, so one that was typed is not part of the name. */
export const withoutHash = (name: string) => name.trim().replace(/^#+/, "").trim();

/** 1 to 50 characters. Postgres cannot store the NUL character. */
export const isTagName = (name: string) => name.length >= 1 && name.length <= 50 && !name.includes("\0");
