import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Priority } from "@/modules/tasks/domain/tasks";
import { CheckIcon } from "../shell/icons";
import { focusRing } from "../shell/styles";
import { isCompleting } from "./store/repeat-state";
import type { StoredTask } from "./store/task-state";

export const PRIORITY_NAMES = ["None", "Low", "Medium", "High"] as const;

const pillColours = {
  1: "bg-priority-low-bg text-priority-low-ink",
  2: "bg-priority-med-bg text-priority-med-ink",
  3: "bg-priority-high-bg text-priority-high-ink",
};

const boxColours = {
  0: "border-border-control",
  1: "border-priority-low-ink",
  2: "border-priority-med-ink",
  3: "border-priority-high-ink",
};

export const pill = "rounded-full px-2 py-0.5 text-xs";

export function PriorityPill({ priority }: { priority: Priority }) {
  if (priority === 0) return null;
  return (
    <span className={`shrink-0 ${pill} font-medium ${pillColours[priority]}`}>
      <span className="sr-only">Priority: </span>
      {PRIORITY_NAMES[priority]}
    </span>
  );
}

export function SubtaskProgress({ completed, total }: { completed: number; total: number }) {
  if (total === 0) return null;
  return (
    <span className={`shrink-0 ${pill} bg-surface-active text-ink-secondary tabular-nums`}>
      <span aria-hidden="true">
        {completed}/{total}
      </span>
      <span className="sr-only">
        {completed} of {total} subtasks completed
      </span>
    </span>
  );
}

/**
 * The box is small and its label is what a finger hits. While an occurrence is being completed it is checked, and does
 * nothing. The same goes for one that is not saved yet: `disabled` would take the focus away.
 */
export function CompleteCheckbox({
  task,
  onChange,
}: {
  task: StoredTask;
  onChange: (completed: boolean) => void;
}) {
  const completed = task.completedAt !== null;
  const isBusy = !completed && isCompleting(task);
  return (
    <label className="relative flex size-11 shrink-0 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        checked={completed || isBusy}
        aria-disabled={task.isUnsaved ? "true" : undefined}
        onChange={() => {
          if (!isBusy && !task.isUnsaved) onChange(!completed);
        }}
        aria-label={`${completed ? "Reopen" : "Complete"} ${task.title}`}
        className={`size-[18px] cursor-pointer appearance-none rounded border-2 checked:border-accent-primary checked:bg-accent-primary aria-disabled:cursor-default ${boxColours[task.priority]} ${focusRing}`}
      />
      {completed || isBusy ? (
        <span className="pointer-events-none absolute text-accent-primary-ink">
          <CheckIcon />
        </span>
      ) : null}
    </label>
  );
}

/** Every list as options of a select, those in a folder under its name. */
export function ListOptions({ inbox, folders, lists }: ListOverview) {
  const options = (folderId: string | null) =>
    lists
      .filter((list) => list.folderId === folderId)
      .map((list) => (
        <option key={list.id} value={list.id}>
          {list.name}
        </option>
      ));
  return (
    <>
      <option value={inbox.id}>{inbox.name}</option>
      {folders.map((folder) => (
        <optgroup key={folder.id} label={folder.name}>
          {options(folder.id)}
        </optgroup>
      ))}
      {options(null)}
    </>
  );
}

/** The field that chooses a list. Its label is beside it. */
export function ListSelect({
  id,
  overview,
  value,
  onChange,
}: {
  id: string;
  overview: ListOverview;
  value: string;
  onChange: (listId: string) => void;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`mt-2 h-11 w-full rounded-lg border border-border-control bg-surface-card px-3 text-ink-primary ${focusRing}`}
    >
      <ListOptions {...overview} />
    </select>
  );
}

export const findListIn = ({ inbox, lists }: ListOverview, id: string) =>
  [inbox, ...lists].find((list) => list.id === id);
