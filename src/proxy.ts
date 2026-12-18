import { NextResponse } from "next/server";
import { isErrorTestEnabled } from "@/lib/error-test";

/**
 * Gates the error-test endpoints before rendering. A page check alone cannot do this: with Cache Components
 * the static shell streams first, so a disabled page would answer 200 with not-found content.
 */
export function proxy(): NextResponse {
  // no-store, so no cache keeps serving this 404 after the flag is turned on for a test.
  if (!isErrorTestEnabled()) {
    return new NextResponse("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/debug/:path*", "/api/debug/:path*"],
};
