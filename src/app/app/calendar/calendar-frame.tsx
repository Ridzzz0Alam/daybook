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

function AgendaSkeleton() {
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

function MonthSkeleton() {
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

function DaySkeleton() {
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

function DaysSkeleton({ count }: { count: number }) {
  return (
    <div className="p-4 sm:px-6">
      <p className="sr-only">Loading calendar…</p>
      <div aria-hidden="true" className={`flex gap-1 ${pulse}`}>
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="flex-1 space-y-6">
            <div className={`h-11 ${bar}`} />
            <div className={`h-15 ${bar}`} />
            <div className={`h-15 ${bar}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

function TimelineSkeleton() {
  return (
    <div className="p-4 sm:px-6">
      <p className="sr-only">Loading calendar…</p>
      <div aria-hidden="true" className={`space-y-3 ${pulse}`}>
        <div className={`h-8 ${bar}`} />
        {["ml-[10%] w-1/3", "ml-[25%] w-1/2", "ml-[15%] w-1/4", "ml-[40%] w-2/5"].map((place) => (
          <div key={place} className={`h-7 ${bar} ${place}`} />
        ))}
      </div>
    </div>
  );
}

/** For each view, what is there before its tasks are. */
export const SKELETONS = {
  agenda: <AgendaSkeleton />,
  month: <MonthSkeleton />,
  week: <DaysSkeleton count={7} />,
  "three-days": <DaysSkeleton count={3} />,
  day: <DaySkeleton />,
  timeline: <TimelineSkeleton />,
};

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
