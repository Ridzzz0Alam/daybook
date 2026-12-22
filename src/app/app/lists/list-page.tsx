import type { ReactNode } from "react";

/** The page of a list, the Inbox included. Tasks come with 003-T6. */
export function ListPage({ title }: { title: string }) {
  return (
    <ListFrame heading={<h1 className="truncate text-xl font-semibold tracking-tight">{title}</h1>}>
      <p className="py-16 text-center text-sm text-ink-secondary">No tasks yet.</p>
    </ListFrame>
  );
}

export function ListPageSkeleton() {
  return (
    <ListFrame
      heading={
        <>
          <p className="sr-only">Loading list…</p>
          <div
            aria-hidden="true"
            className="h-7 w-40 animate-pulse rounded-lg bg-surface-active motion-reduce:animate-none"
          />
        </>
      }
    />
  );
}

function ListFrame({ heading, children }: { heading: ReactNode; children?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      {heading}
      {children}
    </div>
  );
}
