"use client";

import type { RefObject } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { PlusIcon } from "../shell/icons";
import { primaryButton } from "../shell/styles";
import type { CalendarViewName } from "./address";
import { CalendarHeader } from "./calendar-frame";
import type { RangeTitle } from "./calendar-text";
import { DateNavigation, ViewSwitcher } from "./date-navigation";

export function CalendarToolbar({
  titleId,
  title,
  headingRef,
  isSlow,
  view,
  day,
  onMove,
  onView,
  onAdd,
}: {
  titleId: string;
  title: RangeTitle;
  headingRef: RefObject<HTMLHeadingElement | null>;
  isSlow: boolean;
  view: CalendarViewName;
  day: LocalDate;
  onMove: (date: LocalDate | null) => void;
  onView: (view: CalendarViewName) => void;
  onAdd: () => void;
}) {
  return (
    <CalendarHeader>
      <h1
        ref={headingRef}
        id={titleId}
        tabIndex={-1}
        suppressHydrationWarning
        className="line-clamp-2 min-w-0 flex-[1_1_0] text-base leading-tight font-semibold tracking-tight outline-none sm:text-xl @max-md/bar:text-base"
      >
        {/* The server may know other short names of months than the browser. Then the server's stay. */}
        {title.short === title.text ? (
          title.text
        ) : (
          <>
            <span suppressHydrationWarning className="sm:hidden">
              {title.short}
            </span>
            <span suppressHydrationWarning className="max-sm:hidden">
              {title.text}
            </span>
          </>
        )}
      </h1>
      <p role="status" className="shrink-0 text-xs text-ink-secondary">
        {isSlow ? "Loading…" : ""}
      </p>
      <DateNavigation view={view} day={day} onMove={onMove} />
      <ViewSwitcher view={view} onChange={onView} />
      <button type="button" onClick={onAdd} className={`${primaryButton} shrink-0 gap-1.5 max-sm:w-11 max-sm:px-0 @max-md/bar:w-11 @max-md/bar:px-0`}>
        <PlusIcon />
        <span className="max-sm:sr-only @max-md/bar:sr-only">Add task</span>
      </button>
    </CalendarHeader>
  );
}
