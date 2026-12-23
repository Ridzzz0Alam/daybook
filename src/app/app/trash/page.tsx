import type { Metadata } from "next";
import { Suspense } from "react";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { requireSession } from "@/modules/auth/service/session";
import { TrashSkeleton, TrashView } from "./trash-view";

export const metadata: Metadata = {
  title: "Trash — Daybook",
};

export default function TrashPage() {
  return (
    <Suspense fallback={<TrashSkeleton />}>
      <TrashContent />
    </Suspense>
  );
}

async function TrashContent() {
  await requireSession();
  // New each time the server renders this, which it does after a list was deleted or restored in the sidebar.
  return <TrashView version={uuidv7()} />;
}
