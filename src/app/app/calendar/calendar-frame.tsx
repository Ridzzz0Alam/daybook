import type { ReactNode } from "react";

/** The bar above every view: the range, and how to change it. It goes by its own width: beside an open task it is narrow too. */
export function CalendarHeader({ children }: { children: ReactNode }) {
  return (
    <div className="@container/bar border-b border-border-hairline">
      <div className="flex min-h-15 flex-wrap items-center gap-2 px-4 py-2 sm:px-6 lg:py-3">{children}</div>
    </div>
  );
}

const bar = "rounded-lg bg-surface-active";

const pulse = "animate-pulse motion-reduce:animate-none";

export function AgendaSkeleton() {
  return (
    <div>
      <p className="sr-only">Loading calendar…</p>
      <div aria-hidden="true" className={`space-y-6 ${pulse}`}>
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

export function MonthSkeleton() {
  return (
    <div className="lg:h-full">
      <p className="sr-only">Loading calendar…</p>
      <div aria-hidden="true" className={`grid grid-cols-7 gap-1 p-4 sm:px-6 lg:h-full ${pulse}`}>
        {Array.from({ length: 35 }, (_, index) => (
          <div key={index} className={`min-h-11 ${bar}`} />
        ))}
      </div>
    </div>
  );
}

export function DaySkeleton() {
  return (
    <div className="p-4 sm:px-6">
      <p className="sr-only">Loading calendar…</p>
      <div aria-hidden="true" className={`space-y-6 ${pulse}`}>
        <div className={`h-11 ${bar}`} />
        {[1, 2, 3].map((block) => (
          <div key={block} className="flex gap-4">
            <div className={`h-4 w-10 ${bar}`} />
            <div className={`h-15 flex-1 ${bar}`} />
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
