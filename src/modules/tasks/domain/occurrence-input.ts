import { z } from "zod";
import { isValidDate } from "@/lib/dates/local-date";
import { ruleSchema } from "./repeats";
import { dateFields, hasDates, refuseWrongDates } from "./schedule";

/* What the actions on one occurrence need, for the server and for the device, which shows what a waiting action will do. */

/** `occurrenceDate` is the original date of the occurrence, which says which one it is. */
const occurrence = { id: z.uuidv7(), occurrenceDate: z.string().refine(isValidDate) };

export const occurrenceSchema = z.object(occurrence);

/** `changeId` is from the client, which can give it to `undoDates`. */
export const undoableSchema = z.object({ ...occurrence, changeId: z.uuidv7() });

export const moveSchema = z
  .object({ ...occurrence, ...dateFields })
  .superRefine(refuseWrongDates)
  .refine(hasDates, { path: ["dueDate"] });

export const laterSchema = z
  .object({ ...occurrence, ...dateFields, rule: ruleSchema.nullable().default(null), newTaskId: z.uuidv7().optional() })
  .superRefine(refuseWrongDates)
  .refine(hasDates, { path: ["dueDate"] });
