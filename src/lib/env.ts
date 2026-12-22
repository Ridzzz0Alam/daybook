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

const secretText = requiredText.min(32, { error: "must be at least 32 characters" });

const httpUrl = z.url({
  protocol: /^https?$/,
  error: (issue) =>
    issue.input === undefined || issue.input === "" ? "is missing" : "must be an http:// or https:// URL",
});

/** A bare host name, as Vercel's system variables give it. No wildcards: these become trusted hosts. */
const hostName = requiredText.regex(/^[a-z0-9.-]+$/i, { error: "must be a host name without https://" });

const signInVariables = {
  BETTER_AUTH_SECRET: secretText,
  GOOGLE_CLIENT_ID: requiredText,
  GOOGLE_CLIENT_SECRET: requiredText,
};

/** Anywhere but a Vercel production or preview deployment: signs in directly and never needs the proxy secret. */
const localAuthEnvSchema = z
  .object({ ...signInVariables, BETTER_AUTH_URL: httpUrl })
  .transform((env) => ({ ...env, deployment: "local" as const }));

const productionAuthEnvSchema = z
  .object({ ...signInVariables, BETTER_AUTH_URL: httpUrl, OAUTH_PROXY_SECRET: secretText })
  .transform((env) => ({ ...env, deployment: "production" as const }));

/** A preview has no `BETTER_AUTH_URL`: its base URL is the request host, one of the hosts Vercel gave it. */
const previewAuthEnvSchema = z
  .object({
    ...signInVariables,
    OAUTH_PROXY_SECRET: secretText,
    VERCEL_URL: hostName,
    // Not set when a deployment has no Git branch (one made with the Vercel CLI).
    VERCEL_BRANCH_URL: z
      .union([z.literal(""), hostName])
      .optional()
      .transform((value) => value || undefined),
    VERCEL_PROJECT_PRODUCTION_URL: hostName,
  })
  .transform((env) => ({ ...env, deployment: "preview" as const }));

export type AuthEnv =
  | z.infer<typeof localAuthEnvSchema>
  | z.infer<typeof productionAuthEnvSchema>
  | z.infer<typeof previewAuthEnvSchema>;

function authEnvSchemaFor(vercelEnv: string | undefined) {
  if (vercelEnv === "production") return productionAuthEnvSchema;
  if (vercelEnv === "preview") return previewAuthEnvSchema;
  return localAuthEnvSchema;
}

/**
 * Sign-in variables, kept apart from `parseEnv` so that drizzle-kit, the health check and CI's database jobs
 * never need OAuth secrets. `VERCEL_ENV` decides which ones are required (ADR 0006).
 */
export function parseAuthEnv(source: Record<string, string | undefined>): AuthEnv {
  const result = authEnvSchemaFor(source.VERCEL_ENV).safeParse(source);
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
