import { busyStyle, secondaryButton } from "../shell/styles";

/** One answer to a question about a repeating task: a button over the full width, with what it does below it. */
export function ChoiceButton({
  id,
  label,
  note,
  isWrong = false,
  isDanger = false,
  busy = false,
  onClick,
}: {
  id: string;
  label: string;
  note: string;
  /** Whether `note` says that something failed. */
  isWrong?: boolean;
  isDanger?: boolean;
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <div>
      <button
        type="button"
        aria-describedby={`${id}-note`}
        aria-disabled={busy ? "true" : undefined}
        aria-busy={busy ? "true" : undefined}
        onClick={onClick}
        className={`${secondaryButton} w-full ${isDanger ? "text-danger-ink" : ""} ${busyStyle}`}
      >
        {label}
      </button>
      <p
        id={`${id}-note`}
        role={isWrong ? "alert" : undefined}
        className={`mt-1 px-1 text-sm ${isWrong ? "text-danger-ink" : "text-ink-secondary"}`}
      >
        {note}
      </p>
    </div>
  );
}
