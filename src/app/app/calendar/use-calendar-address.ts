"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { changeAddress } from "../tasks/address";
import { type Address, readAddress } from "./address";

/** Browsers allow only so many changes of the address in a while, and an arrow key that is held down makes 30 a second. */
const SETTLE_MS = 150;

/**
 * The view and the date in the address. `go` makes a new entry in the history. `walkTo` is for moving from day to day in a
 * grid: the date changes at once, the address follows when the moving pauses, and Back does not go through every day.
 */
export function useCalendarAddress() {
  const { view, date: inAddress, wrong } = readAddress(useSearchParams());
  const key = `${view} ${inAddress}`;
  const [ahead, setAhead] = useState<{ key: string; day: LocalDate } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The address has caught up, or went elsewhere.
  if (ahead && ahead.key !== key) setAhead(null);
  useEffect(() => () => clearTimeout(timer.current), [key]);

  const wrongNames = wrong.join(" ");
  useEffect(() => {
    if (!wrongNames) return;
    changeAddress(Object.fromEntries(wrongNames.split(" ").map((name) => [name, null])), "replaceState");
  }, [wrongNames]);

  const date = ahead?.key === key ? ahead.day : inAddress;
  return {
    view,
    /** `null` for today. */
    date,
    go(next: Partial<Address>) {
      const target = { view, date, ...next };
      if (target.view === view && target.date === date) return;
      clearTimeout(timer.current);
      if (target.view === view && target.date === inAddress) return setAhead(null);
      // Back returns to the day that the moving had come to.
      if (date !== inAddress) changeAddress({ view, date }, "replaceState");
      changeAddress(target, "pushState");
    },
    walkTo(day: LocalDate) {
      setAhead({ key, day });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => changeAddress({ view, date: day }, "replaceState"), SETTLE_MS);
    },
  };
}
