import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import type { GoogleOptions } from "better-auth/social-providers";
import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { authSchema } from "../db/schema";

export type AuthConfig<Plugins extends BetterAuthPlugin[] = []> = {
  db: Db;
  secret: string;
  /** Unset only on a Vercel preview, where spec 002 T8 derives it from the request host. */
  baseURL: string | undefined;
  google: GoogleOptions;
  /** Plugins that run before `nextCookies()`, such as `testUtils()` in tests; never shipped by the app. */
  plugins?: Plugins;
};

/**
 * Builds a Better Auth instance (ADR 0002, spec 002). The app uses one from `getAuth()`; tests build their own
 * with `testUtils()` against the test database.
 */
export function createAuth<Plugins extends BetterAuthPlugin[] = []>(config: AuthConfig<Plugins>) {
  return betterAuth({
    secret: config.secret,
    baseURL: config.baseURL,
    database: drizzleAdapter(config.db, {
      provider: "pg",
      schema: authSchema,
      usePlural: true,
      // The Neon HTTP driver cannot run interactive transactions (ADR 0007).
      transaction: false,
    }),
    advanced: {
      database: { generateId: () => uuidv7() },
    },
    socialProviders: { google: config.google },
    // Encrypts the access and refresh tokens. Better Auth does not encrypt the id token, and Daybook never
    // reads it after sign-in (identity is in `users`), so it is never stored.
    account: { encryptOAuthTokens: true },
    databaseHooks: {
      account: {
        create: { before: async (account) => ({ data: { ...account, idToken: null } }) },
        update: { before: async (account) => ({ data: { ...account, idToken: null } }) },
      },
    },
    // The session cookie cache stays off (the default), so a deleted session is signed out on the next request.
    // nextCookies() must be the last plugin.
    plugins: [...(config.plugins ?? []), nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
