import type { Metadata } from "next";
import { DragTrial } from "./drag-trial";

export const metadata: Metadata = { title: "Drag trial", robots: { index: false, follow: false } };

/** Task 004-T13: tries dragging by touch on a real phone, with made-up tasks. This branch is never merged. */
export default function Page() {
  return <DragTrial />;
}
