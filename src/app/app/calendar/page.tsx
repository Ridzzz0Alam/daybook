import type { Metadata } from "next";
import { Suspense } from "react";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { loadLists } from "../lists/load-lists";
import { loadTags } from "../tags/load-tags";
import { CalendarSkeleton } from "./calendar-frame";
import { CalendarView } from "./calendar-view";

export const metadata: Metadata = {
  title: "Calendar — Daybook",
};

export default function CalendarPage() {
  return (
    <Suspense fallback={<CalendarSkeleton />}>
      <CalendarContent />
    </Suspense>
  );
}

async function CalendarContent() {
  const [overview, tags] = await Promise.all([loadLists(), loadTags()]);
  // As in the search: new each time the server renders this, which it does after a list was deleted or restored.
  return <CalendarView overview={overview} tags={tags} version={uuidv7()} />;
}
