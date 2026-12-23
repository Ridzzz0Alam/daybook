import type { Metadata } from "next";
import { Suspense } from "react";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { loadLists } from "../lists/load-lists";
import { loadTags } from "../tags/load-tags";
import { SearchSkeleton } from "./search-frame";
import { SearchView } from "./search-view";

export const metadata: Metadata = {
  title: "Search — Daybook",
};

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <SearchContent />
    </Suspense>
  );
}

async function SearchContent() {
  const [overview, tags] = await Promise.all([loadLists(), loadTags()]);
  // New each time the server renders this, which it does after a list was deleted or restored in the sidebar.
  return <SearchView overview={overview} tags={tags} version={uuidv7()} />;
}
