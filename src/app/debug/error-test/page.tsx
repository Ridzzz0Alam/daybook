import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorTestControls } from "./error-test-controls";

export const metadata: Metadata = {
  title: "Error test",
  robots: { index: false, follow: false },
};

// src/proxy.ts answers 404 before this renders while ERROR_TEST_ENABLED is off.
export default function Page() {
  return (
    <main className="flex flex-col gap-4 p-8">
      <h1 className="text-xl font-semibold">Error test</h1>
      <Suspense fallback={<p>Loading…</p>}>
        <ErrorTestControls />
      </Suspense>
    </main>
  );
}
