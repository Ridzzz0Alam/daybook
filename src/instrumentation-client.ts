import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/observability";

// Runs in the browser before the app hydrates. NEXT_PUBLIC_* values are inlined at build time;
// NEXT_PUBLIC_VERCEL_ENV is a Vercel system variable.
Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.NEXT_PUBLIC_VERCEL_ENV));
