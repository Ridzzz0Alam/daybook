import type { ReactNode } from "react";

const header = "flex min-h-15 items-center gap-2 border-b border-border-hairline px-4 py-2 sm:px-6 lg:py-3";

/** The bar above every view: the range, and how to change it. */
export function CalendarHeader({ children }: { children: ReactNode }) {
  return <div className={header}>{children}</div>;
}

const bar = "rounded-lg bg-surface-active";

export function AgendaSkeleton() {
  return (
    <div>
      <p className="sr-only">Loading calendar…</p>
      <div aria-hidden="true" className="animate-pulse space-y-6 motion-reduce:animate-none">
        {[1, 2, 3].map((day) => (
          <div key={day} className="space-y-3">
            <div className={`h-4 w-36 ${bar}`} />
            <div className={`h-9 ${bar}`} />
            <div className={`h-9 ${bar}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export const agendaWidth = "mx-auto w-full max-w-3xl px-4 py-4 sm:px-6";

export function CalendarSkeleton() {
  return (
    <div>
      <CalendarHeader>
        <h1 className="text-base font-semibold tracking-tight sm:text-xl">Calendar</h1>
      </CalendarHeader>
      <div className={agendaWidth}>
        <AgendaSkeleton />
      </div>
    </div>
  );
}
