import { test as base } from "@playwright/test";
import type { TestHelpers } from "better-auth/plugins";
import { createDb } from "@/lib/db/client";
import { parseAuthEnv, parseEnv } from "@/lib/env";
import { createTestUsers, deleteTestUsers, getTestHelpersFor } from "@/test/auth";

export type SignedInUser = { id: string; email: string };

/**
 * `signedInUser` saves a user in the app's own database and puts a session cookie for it in the browser
 * context, so a test is signed in without Google. The cookie is signed with the app's `BETTER_AUTH_SECRET`,
 * as the server expects. The user, and its session with it, is deleted after the test.
 *
 * Playwright calls the fixture callback `use`; here it is `provide`, so the React hooks lint rule does not
 * mistake it for a hook.
 */
export const test = base.extend<{ signedInUser: SignedInUser }, { authHelpers: TestHelpers }>({
  authHelpers: [
    async ({}, provide) => {
      const env = parseEnv(process.env);
      const authEnv = parseAuthEnv(process.env);
      if (!authEnv.BETTER_AUTH_URL) throw new Error("BETTER_AUTH_URL must be set for e2e tests");
      await provide(
        await getTestHelpersFor({
          db: createDb(env.DATABASE_URL),
          secret: authEnv.BETTER_AUTH_SECRET,
          baseURL: authEnv.BETTER_AUTH_URL,
        }),
      );
    },
    { scope: "worker" },
  ],

  signedInUser: async ({ authHelpers, context, baseURL }, provide) => {
    const [user] = await createTestUsers(1, authHelpers);
    if (!user) throw new Error("createTestUsers(1) returned no user");
    try {
      const domain = new URL(baseURL ?? "http://localhost:3000").hostname;
      await context.addCookies(await authHelpers.getCookies({ userId: user.id, domain }));
      await provide({ id: user.id, email: user.email });
    } finally {
      await deleteTestUsers([user.id], authHelpers);
    }
  },
});

export { expect } from "@playwright/test";
