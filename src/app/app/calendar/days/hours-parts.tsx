"use client";

import { type RefObject, useEffect, useEffectEvent } from "react";
import { useDates } from "../../dates/dates-provider";
import { hourText } from "../calendar-text";
import type { Hour } from "./day-hours";

/** The strip at the left of the hours. */
export const gutter = "w-14 shrink-0 text-xs text-ink-secondary sm:w-16";

/** The hours at the left. A screen reader has them in the buttons, so whatever is around this is hidden from it. */
export function HourLabels({ hours }: { hours: Hour[] }) {
  const context = useDates();
  return hours.map((hour) => (
    <p key={hour.top} style={{ top: hour.top }} className="absolute right-2 left-0 -translate-y-1/2 text-right tabular-nums">
      {hourText(hour, context)}
    </p>
  ));
}

/** Scrolls to `minute` when the hours open, and whenever `key` changes. */
export function useOpeningHour(scroller: RefObject<HTMLDivElement | null>, minute: number, key: string) {
  const open = useEffectEvent(() => {
    // Newer browsers answer with a promise, which an effect must not return.
    scroller.current?.scrollTo({ top: minute, behavior: "instant" });
  });
  useEffect(() => open(), [key]);
}
