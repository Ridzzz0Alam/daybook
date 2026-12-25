"use client";

import { useSearchParams } from "next/navigation";
import { createContext, type ReactNode, use } from "react";

const QueryContext = createContext<Promise<string> | null>(null);

/** Gives the pages the query of the address while the server renders them. As in `DatesProvider`, it is a promise. */
export function AddressProvider({ query, children }: { query: Promise<string>; children: ReactNode }) {
  return <QueryContext value={query}>{children}</QueryContext>;
}

/**
 * The query of the address. Use this under `/app` in place of `useSearchParams`, which is empty there on the server
 * (see `lib/page-query.ts`), so that the HTML and the browser's first render are the same.
 */
export function useAddressQuery(): { get(name: string): string | null } {
  const query = use(QueryContext);
  const inBrowser = useSearchParams();
  if (!query) throw new Error("useAddressQuery needs an AddressProvider around it");
  return typeof window === "undefined" ? new URLSearchParams(use(query)) : inBrowser;
}
