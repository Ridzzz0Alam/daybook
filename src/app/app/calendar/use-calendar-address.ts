"use client";

import { useEffect, useState } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { useAddressQuery } from "../shell/address-provider";
import { changeAddress } from "../tasks/address";
import { type Address, readAddress } from "./address";

/** Browsers allow only so many changes of the address in a while, and an arrow key that is held down makes 30 a second. */
const SETTLE_MS = 150;

/**
 * Where the moving has come to, seen from the address `key`. `sent` is the address that was written for it last, and that the
 * page may not have yet.
 */
type Ahead = { key: string; day: LocalDate; sent: string | null };

/**
 * The view and the date in the address. `go` makes a new entry in the history. `walkTo` is for moving from day to day in a
 * grid: the date changes at once, the address follows when the moving pauses, and Back does not go through every day.
 */
export function useCalendarAddress() {
  const { view, date: inAddress, wrong } = readAddress(useAddressQuery());
  const key = `${view} ${inAddress}`;
  const [ahead, setAhead] = useState<Ahead | null>(null);
  if (ahead && ahead.key !== key) {
    // The address has caught up, or went elsewhere. If the moving went on meanwhile, it is still ahead.
    const isBehind = ahead.sent === key && ahead.day !== inAddress;
    setAhead(isBehind ? { key, day: ahead.day, sent: null } : null);
  }
  const waiting = ahead?.key === key && ahead.sent !== `${view} ${ahead.day}` ? ahead.day : null;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      changeAddress({ view, date: waiting }, "replaceState");
      setAhead((now) => now && { ...now, sent: `${view} ${waiting}` });
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [view, waiting]);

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
      if (target.view === view && target.date === inAddress) return setAhead(null);
      // Back returns to the day that the moving had come to.
      if (date !== inAddress) changeAddress({ view, date }, "replaceState");
      changeAddress(target, "pushState");
      // Nothing more to write for the moving.
      setAhead((now) => now && { ...now, sent: `${view} ${now.day}` });
    },
    walkTo(day: LocalDate) {
      setAhead((now) => ({ key, day, sent: now?.sent ?? null }));
    },
  };
}
