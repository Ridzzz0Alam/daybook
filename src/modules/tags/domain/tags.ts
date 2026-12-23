import { z } from "zod";

export type Tag = { id: string; name: string };

/** The app shows a `#` before every tag, so one that was typed is not part of the name. */
const withoutHash = (name: string) => name.trim().replace(/^#+/, "").trim();

/** The name of a tag: 1 to 50 characters after that. Postgres cannot store the NUL character. */
export const tagNameSchema = z
  .string()
  .transform(withoutHash)
  .refine((name) => name.length >= 1 && name.length <= 50 && !name.includes("\0"));
