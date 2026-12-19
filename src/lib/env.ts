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

const requiredText = z.string({ error: "is missing" }).min(1, { error: "is missing" });

function describeIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ");
}

const envSchema = z.object({
  DATABASE_URL: postgresUrl,
  // Better Stack's Sentry-compatible DSN; without it the server reports no errors.
  SENTRY_DSN: optionalUrl,
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment variables: ${describeIssues(result.error)}. See .env.example.`);
  }
  return result.data;
}

let cachedEnv: Env | undefined;

export function getEnv(): Env {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}

/**
 * Sign-in variables, kept apart from `parseEnv` so that drizzle-kit, the health check and CI's database jobs
 * never need OAuth secrets. On a Vercel preview `BETTER_AUTH_URL` stays unset: the base URL comes from the
 * request host (spec 002, T8).
 */
const authEnvSchema = z
  .object({
    VERCEL_ENV: z.string().optional(),
    BETTER_AUTH_SECRET: requiredText.min(32, { error: "must be at least 32 characters" }),
    BETTER_AUTH_URL: z
      .union([z.literal(""), z.url({ protocol: /^https?$/, error: "must be an http:// or https:// URL" })])
      .optional()
      .transform((value) => value || undefined),
    GOOGLE_CLIENT_ID: requiredText,
    GOOGLE_CLIENT_SECRET: requiredText,
  })
  .superRefine((env, ctx) => {
    if (env.VERCEL_ENV !== "preview" && env.BETTER_AUTH_URL === undefined) {
      ctx.addIssue({ code: "custom", path: ["BETTER_AUTH_URL"], message: "is missing" });
    }
  })
  .transform((env) => ({
    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: env.BETTER_AUTH_URL,
    GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET,
  }));

export type AuthEnv = z.infer<typeof authEnvSchema>;

export function parseAuthEnv(source: Record<string, string | undefined>): AuthEnv {
  const result = authEnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid sign-in environment variables: ${describeIssues(result.error)}. See .env.example.`);
  }
  return result.data;
}

let cachedAuthEnv: AuthEnv | undefined;

export function getAuthEnv(): AuthEnv {
  cachedAuthEnv ??= parseAuthEnv(process.env);
  return cachedAuthEnv;
}
