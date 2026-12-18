import { z } from "zod";

/** A Postgres connection string; an absent or empty value reads as "is missing". */
export const postgresUrl = z.url({
  protocol: /^postgres(?:ql)?$/,
  error: (issue) =>
    issue.input === undefined || issue.input === "" ? "is missing" : "must be a postgres:// or postgresql:// URL",
});

/** Optional URL; an empty value (as Vercel and `.env.example` leave it) reads as not set. */
const optionalUrl = z
  .union([z.literal(""), z.url({ error: "must be a URL" })])
  .optional()
  .transform((value) => value || undefined);

const envSchema = z.object({
  DATABASE_URL: postgresUrl,
  // Better Stack's Sentry-compatible DSN; without it the server reports no errors.
  SENTRY_DSN: optionalUrl,
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".")} ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment variables: ${details}. See .env.example.`);
  }
  return result.data;
}

let cachedEnv: Env | undefined;

export function getEnv(): Env {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}
