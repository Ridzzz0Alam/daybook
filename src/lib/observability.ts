/**
 * Options shared by the server (`src/instrumentation.ts`) and browser (`src/instrumentation-client.ts`)
 * Sentry SDKs. Events go to Better Stack, which accepts the Sentry protocol (ADR 0004).
 * Errors only for now: no tracing or session replay until observability work in Phase 10.
 */
export function sentryOptions(dsn: string | undefined, vercelEnv: string | undefined) {
  return {
    dsn,
    enabled: Boolean(dsn),
    environment: vercelEnv ?? "development",
    sendDefaultPii: false,
  };
}
