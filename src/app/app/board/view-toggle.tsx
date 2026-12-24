import type { List } from "@/modules/lists/domain/lists";
import { Segmented } from "../shell/segmented";

const VIEWS = [
  ["list", "List"],
  ["board", "Board"],
] as const;

export function ViewToggle({ view, onChange }: { view: List["view"]; onChange: (view: List["view"]) => void }) {
  return <Segmented label="View" options={VIEWS} value={view} onChange={onChange} buttonStyle="h-10 lg:h-8" />;
}
