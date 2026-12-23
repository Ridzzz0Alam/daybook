import { withoutHash } from "@/modules/tags/domain/tag-name";
import type { Tag } from "@/modules/tags/domain/tags";

/** `tag` is one to put on the task, and `create` the name of one to make first. */
export type TagOption = { tag: Tag } | { create: string };

const key = (name: string) => name.toLowerCase();

/** What the picker offers for a typed text: the tags with it that the task does not have, then a new tag of that name. */
export function tagOptions(tags: Tag[], tagIds: string[], text: string): TagOption[] {
  const name = withoutHash(text);
  const matching = tags.filter((tag) => !tagIds.includes(tag.id) && key(tag.name).includes(key(name)));
  // The tag with exactly this name comes first, because Enter takes the first one.
  const isExact = (tag: Tag) => key(tag.name) === key(name);
  const options: TagOption[] = [...matching.filter(isExact), ...matching.filter((tag) => !isExact(tag))].map((tag) => ({
    tag,
  }));
  return name && !tags.some(isExact) ? [...options, { create: name }] : options;
}
