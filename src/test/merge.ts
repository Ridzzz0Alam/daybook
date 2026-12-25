import { type Clocks, type Entity, type Fields, mergeFields } from "@/modules/sync/domain/merge";

export type Change = { fields: Fields; hlc: string };

/** Every order of a few items. */
export function orders<Item>(items: readonly Item[]): Item[][] {
  if (items.length === 0) return [[]];
  return items.flatMap((item, index) => orders(items.toSpliced(index, 1)).map((rest) => [item, ...rest]));
}

/** What is there after changes that arrive in this order. */
export function applyChanges(entity: Entity, changes: readonly Change[]) {
  let state: { fields: Fields; tags: Record<string, boolean>; clocks: Clocks } = { fields: {}, tags: {}, clocks: {} };
  for (const change of changes) {
    const merged = mergeFields(entity, state.clocks, change);
    if (!merged) throw new Error(`Refused: ${JSON.stringify(change)}`);
    state = { fields: { ...state.fields, ...merged.fields }, tags: { ...state.tags, ...merged.tags }, clocks: merged.clocks };
  }
  return state;
}
