/** Under a button that does nothing offline, and read with it: give it `id` as `aria-describedby`. */
export function NeedsConnection({ id, className = "" }: { id: string; className?: string }) {
  return (
    <p id={id} className={`text-xs text-ink-secondary ${className}`}>
      Needs a connection.
    </p>
  );
}
