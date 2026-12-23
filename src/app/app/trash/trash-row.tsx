import type { TrashItem } from "@/modules/trash/domain/trash";
import { ListIcon, TaskIcon } from "../shell/icons";
import { busyStyle, secondaryButton } from "../shell/styles";
import { describeItem } from "./trash-items";

/** One thing in the trash, with what can be done about it. */
export function TrashRow({
  item,
  busy,
  onRestore,
  onDelete,
}: {
  item: TrashItem;
  busy: boolean;
  onRestore: () => void;
  onDelete: () => void;
}) {
  const label = item.kind === "list" ? "List" : item.parentId ? "Subtask" : null;
  return (
    <li
      data-item={item.id}
      className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border-hairline py-3"
    >
      <div className="flex min-w-0 flex-1 basis-60 items-start gap-3">
        <span className="mt-0.5 text-ink-secondary">{item.kind === "list" ? <ListIcon /> : <TaskIcon />}</span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm">
            <span title={item.name} className="truncate">
              {item.name}
            </span>
            {label ? (
              <span className="shrink-0 rounded-full bg-surface-active px-2 py-0.5 text-xs text-ink-secondary">
                {label}
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 text-xs break-words text-ink-secondary">{describeItem(item, new Date())}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          aria-label={`${busy ? "Restoring…" : "Restore"} ${item.name}`}
          aria-disabled={busy ? "true" : undefined}
          aria-busy={busy ? "true" : undefined}
          onClick={onRestore}
          className={`${secondaryButton} ${busyStyle}`}
        >
          {busy ? "Restoring…" : "Restore"}
        </button>
        <button
          type="button"
          aria-label={`Delete for good ${item.name}`}
          onClick={onDelete}
          className={`${secondaryButton} text-danger-ink`}
        >
          Delete for good
        </button>
      </div>
    </li>
  );
}
