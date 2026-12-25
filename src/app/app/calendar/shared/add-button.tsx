import { PlusIcon } from "../../shell/icons";
import { focusRing } from "../../shell/styles";

/** A "+" that adds a task to a day. */
export function AddButton({
  label,
  className,
  tabIndex,
  onClick,
}: {
  label: string;
  className: string;
  tabIndex?: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      tabIndex={tabIndex}
      onClick={onClick}
      className={`flex shrink-0 items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-hover hover:text-ink-primary ${focusRing} ${className}`}
    >
      <PlusIcon />
    </button>
  );
}
