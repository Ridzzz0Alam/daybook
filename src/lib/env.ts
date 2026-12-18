import { z } from "zod";

/** A Postgres connection string; an absent or empty value reads as "is missing". */
export const postgresUrl = z.url({
  protocol: /^postgres(?:ql)?$/,
  error: (issue) =>
    issue.input === undefined || issue.input === "" ? "is missing" : "must be a postgres:// or postgresql:// URL",
});

const envSchema = z.object({
  DATABASE_URL: postgresUrl,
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
