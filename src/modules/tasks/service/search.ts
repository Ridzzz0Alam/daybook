import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { invalidInput, type ServiceResult } from "@/lib/service-result";
import { findListedTasks, findMatches } from "../db/search-queries";
import { isSearchText, type SearchPage, toTsQuery } from "../domain/search";
import { PAGE_SIZE } from "./task-pages";

const searchSchema = z.object({
  query: z.string().refine(isSearchText),
  after: z.object({ match: z.enum(["title", "notes"]), id: z.uuidv7() }).optional(),
});

/**
 * Tasks and subtasks of every list, open and completed, that have a word beginning with each word of `query` in their
 * title or notes. Those with all of them in the title come first, then the newest. Without words, nothing is found.
 */
export async function searchTasks(userId: string, input: unknown): Promise<ServiceResult<SearchPage>> {
  const parsed = searchSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { query, after } = parsed.data;
  const anywhere = toTsQuery(query, "anywhere");
  const inTitle = toTsQuery(query, "title");
  if (!anywhere || !inTitle) return { ok: true, tasks: [], next: null };

  const db = getDb();
  const start = after && { inTitle: after.match === "title", id: after.id };
  const found = await findMatches(db, userId, { anywhere, inTitle }, start, PAGE_SIZE + 1);
  const page = found
    .slice(0, PAGE_SIZE)
    .map(({ id, inTitle, parentTitle }) => ({ id, parentTitle, match: inTitle ? ("title" as const) : ("notes" as const) }));
  const last = page.at(-1);
  const rows = last ? await findListedTasks(db, userId, page.map(({ id }) => id)) : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  return {
    ok: true,
    tasks: page.flatMap((match) => {
      // It is not there if it was deleted in between.
      const task = byId.get(match.id);
      return task ? [{ ...task, ...match }] : [];
    }),
    next: found.length > PAGE_SIZE && last ? { match: last.match, id: last.id } : null,
  };
}
