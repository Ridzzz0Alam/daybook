import { textFinder } from "@/modules/tasks/domain/find-text";
import type { SearchMatch } from "@/modules/tasks/domain/search";
import type { StoredTask } from "../tasks/store/task-state";

type Matches = ReadonlyMap<string, SearchMatch>;

/**
 * The search in the copy on the device, in the order of the server: found in the title first, and then the newest first. `kept` are the
 * results until now: a task stays in its place while the user edits what it was found by.
 */
export function searchCopy(tasks: Iterable<StoredTask>, query: string, kept: Matches = new Map()): Map<string, SearchMatch> {
  const find = textFinder(query);
  const found = new Map(kept);
  for (const { id, title, notes = "", repeatOf } of find ? tasks : []) {
    const match = repeatOf ? null : find?.({ title, notes });
    if (match && !found.has(id)) found.set(id, match);
  }
  const rank = { title: 0, notes: 1 };
  return new Map([...found].sort(([a, inA], [b, inB]) => rank[inA] - rank[inB] || (a < b ? 1 : -1)));
}
