import { z } from "zod";
import { positionKeySchema } from "@/lib/db/position-key";
import { nameSchema } from "./lists";

/* What a change can say about a folder, a list or a column. For the server and the device, as `modules/tasks/domain/synced.ts`. */

const place = { name: nameSchema, position: positionKeySchema };

export const folderFieldsSchema = z.strictObject(place).partial();

export const listFieldsSchema = z
  .strictObject({ ...place, folderId: z.uuidv7().nullable(), view: z.enum(["list", "board"]), trashed: z.boolean() })
  .partial();

export const columnFieldsSchema = z.strictObject({ ...place, listId: z.uuidv7() }).partial();

export const REQUIRED_FIELDS = {
  folder: ["name", "position"],
  list: ["name", "folderId", "position"],
  column: ["name", "listId", "position"],
} as const;
