import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { oAuthProxy } from "better-auth/plugins";
import type { GoogleOptions } from "better-auth/social-providers";
import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { authSchema } from "../db/schema";
import type { DeploymentOptions } from "./auth-options";

export type AuthConfig<Plugins extends BetterAuthPlugin[] = []> = Partial<DeploymentOptions> & {
  db: Db;
  secret: string;
  baseURL: DeploymentOptions["baseURL"];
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
    trustedOrigins: config.trustedOrigins,
    // Our landing shows the error, also when Better Auth has lost the sign-in state.
    onAPIError: { errorURL: "/" },
    database: drizzleAdapter(config.db, {
      provider: "pg",
      schema: authSchema,
      usePlural: true,
      // A new user and its Google account are saved together or not at all. The session follows separately.
      transaction: true,
    }),
    advanced: {
      database: { generateId: () => uuidv7() },
      // The default everywhere except under NODE_ENV=test, where Better Auth would skip the check.
      disableOriginCheck: false,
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
    plugins: [
      ...(config.oauthProxy ? [oAuthProxy(config.oauthProxy)] : []),
      ...(config.plugins ?? []),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
