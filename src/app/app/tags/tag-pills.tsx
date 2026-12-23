import type { Tag } from "@/modules/tags/domain/tags";
import { pill } from "../tasks/task-parts";

/** The tags that a task has, by name. `tags` are all tags of the user, in that order. */
export const tagsOn = (task: { tagIds: string[] }, tags: Tag[]) => tags.filter(({ id }) => task.tagIds.includes(id));

/**
 * The first tags of a task on its row: two, or one on small screens, and how many more there are. With `isNarrow`, as on
 * a card, it is one on every screen.
 */
export function TagPills({ tags, isNarrow = false }: { tags: Tag[]; isNarrow?: boolean }) {
  if (tags.length === 0) return null;
  return (
    <span className="flex min-w-0 shrink-[4] items-center gap-1">
      <span className="sr-only">Tags: {tags.map(({ name }) => `#${name}`).join(", ")}</span>
      {tags.slice(0, isNarrow ? 1 : 2).map(({ id, name }, index) => (
        <span
          key={id}
          aria-hidden="true"
          className={`max-w-24 min-w-0 truncate max-sm:max-w-16 ${pill} bg-surface-active text-ink-secondary ${index > 0 ? "max-sm:hidden" : ""}`}
        >
          #{name}
        </span>
      ))}
      <MoreTags count={tags.length - 1} className={isNarrow ? "" : "sm:hidden"} />
      {isNarrow ? null : <MoreTags count={tags.length - 2} className="max-sm:hidden" />}
    </span>
  );
}

function MoreTags({ count, className }: { count: number; className: string }) {
  if (count <= 0) return null;
  return (
    <span aria-hidden="true" className={`shrink-0 text-xs text-ink-secondary ${className}`}>
      +{count}
    </span>
  );
}
