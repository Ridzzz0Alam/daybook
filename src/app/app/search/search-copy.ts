import { textFinder } from "@/modules/tasks/domain/find-text";
import type { SearchMatch } from "@/modules/tasks/domain/search";
import type { StoredTask } from "../tasks/store/task-state";

/** The search in the copy on the device, in the order of the server: found in the title first, and then the newest first. */
export function searchCopy(tasks: Iterable<StoredTask>, query: string): Map<string, SearchMatch> {
  const find = textFinder(query);
  const found: Record<SearchMatch, string[]> = { title: [], notes: [] };
  for (const { id, title, notes = "", repeatOf } of find ? tasks : []) {
    const match = repeatOf ? null : find?.({ title, notes });
    if (match) found[match].push(id);
  }
  const newestFirst = (match: SearchMatch) => found[match].sort().reverse().map((id) => [id, match] as const);
  return new Map([...newestFirst("title"), ...newestFirst("notes")]);
}
