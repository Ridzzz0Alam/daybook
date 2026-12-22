import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { isErrorTestEnabled } from "@/lib/error-test";

/**
 * Gates the error-test endpoints before rendering. A page check alone cannot do this: with Cache Components
 * the static shell streams first, so a disabled page would answer 200 with not-found content.
 *
 * Also sends `/app` requests without any session cookie to `/`. This is only an early redirect: an expired
 * or deleted session still has a cookie, so `/app` pages check the session on the server, and `/` never
 * redirects from the cookie here (that would loop). Server actions pass through: each checks the session itself,
 * and its redirect reaches the browser, while a redirect from here would only break the action's response.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;

  if (pathname === "/debug" || pathname.startsWith("/debug/") || pathname === "/api/debug" || pathname.startsWith("/api/debug/")) {
    // no-store, so no cache keeps serving this 404 after the flag is turned on for a test.
    if (!isErrorTestEnabled()) {
      return new NextResponse("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.next();
  }

  const isAppPath = pathname === "/app" || pathname.startsWith("/app/");
  if (isAppPath && !request.headers.has("next-action") && !getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/debug/:path*", "/api/debug/:path*", "/app", "/app/:path*"],
};
