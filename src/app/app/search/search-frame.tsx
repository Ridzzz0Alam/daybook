import type { ReactNode, Ref } from "react";

export function SearchFrame({
  inert,
  headingRef,
  children,
}: {
  inert?: boolean;
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}) {
  return (
    <div inert={inert} className="mx-auto flex max-w-3xl min-w-0 flex-1 flex-col px-4 pt-4 sm:px-6">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="flex min-h-11 items-center text-xl font-semibold tracking-tight outline-none"
      >
        Search
      </h1>
      {children}
    </div>
  );
}

export function RowsSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse space-y-3 motion-reduce:animate-none">
      {[1, 2, 3, 4].map((row) => (
        <div key={row} className="h-13 rounded-lg bg-surface-active" />
      ))}
    </div>
  );
}

export function SearchSkeleton() {
  return (
    <SearchFrame>
      <p className="sr-only">Loading search…</p>
      <div aria-hidden="true" className="mt-3 h-11 animate-pulse rounded-lg bg-surface-active motion-reduce:animate-none" />
    </SearchFrame>
  );
}
