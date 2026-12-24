"use client";

import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { flushSync } from "react-dom";
import { addDays, type LocalDate, startOfWeek } from "@/lib/dates/local-date";
import { formatDate } from "./date-text";
import { useDates } from "./dates-provider";
import { dayForKey } from "./month";

/** "Mo" for "Mon". Other scripts have no such short form, so there the name stays as the browser gives it. */
export const shorten = (weekday: string) => weekday.replace(/^(\p{Script=Latin}{2}).*$/u, "$1");

/**
 * The frame of a grid of days: the names of the weekdays, and the keys that move from day to day. `children` are the rows.
 * In them, the button of the `active` day has `activeRef` and is the only one that Tab reaches.
 */
export function MonthTable({
  active,
  activeRef,
  onActive,
  hasLongNames = false,
  headStyle = "",
  children,
  ...table
}: {
  active: LocalDate;
  activeRef: RefObject<HTMLButtonElement | null>;
  onActive: (date: LocalDate) => void;
  /** "Mon" and not "Mo". */
  hasLongNames?: boolean;
  headStyle?: string;
  className: string;
  "aria-labelledby": string;
  children: ReactNode;
}) {
  const { weekStart, locale } = useDates();
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const day = addDays(startOfWeek(active, weekStart), index);
    const short = formatDate(day, locale, { weekday: "short" });
    return { long: formatDate(day, locale, { weekday: "long" }), short: hasLongNames ? short : shorten(short) };
  });

  function handleKeyDown(event: KeyboardEvent) {
    // Alt and an arrow go back in the browser, for example.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = dayForKey(active, event, weekStart);
    if (!next) return;
    event.preventDefault();
    flushSync(() => onActive(next));
    activeRef.current?.focus();
  }

  return (
    <table role="grid" onKeyDown={handleKeyDown} {...table}>
      <thead>
        <tr className="h-6">
          {weekdays.map(({ long, short }) => (
            <th key={long} scope="col" abbr={long} className={`p-0 text-xs font-normal text-ink-secondary ${headStyle}`}>
              {short}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}
