"use client";

import * as Sentry from "@sentry/nextjs";
import NextError from "next/error";
import { useEffect } from "react";

/** Last-resort boundary: replaces the root layout when it fails, and reports the error. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        {/* The App Router does not expose a status code here, so 0 renders the generic message. */}
        <NextError statusCode={0} />
      </body>
    </html>
  );
}
