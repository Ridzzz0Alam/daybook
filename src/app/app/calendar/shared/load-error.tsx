import { secondaryButton } from "../../shell/styles";

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-center gap-3 px-4 py-8 text-sm text-danger-ink">
      Could not load calendar tasks. Please try again.
      <button type="button" onClick={onRetry} className={`${secondaryButton} text-ink-primary`}>
        Try again
      </button>
    </div>
  );
}
