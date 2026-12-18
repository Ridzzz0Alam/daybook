import * as Sentry from "@sentry/nextjs";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("@/lib/env");
    const { sentryOptions } = await import("@/lib/observability");
    // Fails fast on a bad env, before the server takes any request.
    const env = getEnv();
    Sentry.init(sentryOptions(env.SENTRY_DSN, process.env.VERCEL_ENV));
  }
}

/** Reports errors thrown in server components, route handlers and proxies. */
export const onRequestError = Sentry.captureRequestError;
