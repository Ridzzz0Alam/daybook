import type { List } from "@/modules/lists/domain/lists";
import { focusRing } from "../shell/styles";

const VIEWS = [
  ["list", "List"],
  ["board", "Board"],
] as const;

export function ViewToggle({ view, onChange }: { view: List["view"]; onChange: (view: List["view"]) => void }) {
  return (
    <div role="group" aria-label="View" className="flex shrink-0 rounded-lg border border-border-control p-0.5">
      {VIEWS.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          onClick={() => onChange(value)}
          className={`h-10 rounded-md px-3 text-sm lg:h-8 ${focusRing} ${
            view === value ? "bg-accent-primary font-medium text-accent-primary-ink" : "hover:bg-surface-hover"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
