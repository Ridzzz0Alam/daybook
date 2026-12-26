import { z } from "zod";
import { positionKeySchema } from "@/lib/db/position-key";
import { ruleSchema } from "./repeats";
import { dateFields, instantSchema, refuseWrongDates } from "./schedule";
import { notesSchema, prioritySchema, titleSchema } from "./tasks";

/*
 * What a change can say about a task. The server checks it when it arrives, and the device when it shows what a waiting change will do.
 */

const taskSchema = z
  .strictObject({
    title: titleSchema,
    notes: notesSchema,
    priority: prioritySchema,
    completed: z.boolean(),
    dueDate: z.string().nullable(),
    dueAt: instantSchema.nullable(),
    startDate: z.string().nullable(),
    startAt: instantSchema.nullable(),
    timeZone: z.string().nullable(),
    rule: ruleSchema.nullable(),
    listId: z.uuidv7(),
    parentId: z.uuidv7().nullable(),
    columnId: z.uuidv7().nullable(),
    position: positionKeySchema,
    trashed: z.boolean(),
  })
  .partial();

const datesSchema = z
  .object({ ...dateFields, rule: z.custom<z.infer<typeof ruleSchema>>().nullable() })
  .superRefine(refuseWrongDates);

export type SyncedTaskFields = z.infer<typeof taskSchema>;

/** The checked fields, with the rule as an object, or `null` if one of them is wrong. */
export function parseTaskFields({
  tags,
  ...fields
}: Readonly<Record<string, unknown>>): (SyncedTaskFields & { tags?: Record<string, boolean> }) | null {
  const parsed = taskSchema.safeParse(fields);
  if (!parsed.success) return null;
  if ("dueDate" in parsed.data && !datesSchema.safeParse(parsed.data).success) return null;
  if (tags === undefined) return parsed.data;
  const parsedTags = z.record(z.uuidv7(), z.boolean()).safeParse(tags);
  return parsedTags.success ? { ...parsed.data, tags: parsedTags.data } : null;
}

export const REQUIRED_TASK_FIELDS = ["title", "position"] as const;
