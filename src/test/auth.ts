import { randomBytes, randomUUID } from "node:crypto";
import type { User } from "better-auth";
import { testUtils, type TestHelpers } from "better-auth/plugins";
import type { Db } from "@/lib/db/client";
import { createAuth } from "@/modules/auth/service/auth";
import { createTestDb } from "./test-database";

export type TestAuthConfig = { db: Db; secret: string; baseURL: string };

/**
 * The app's own `createAuth()` plus Better Auth's `testUtils()`, so test users, sessions and signed cookies are
 * made exactly as in production. Google is never called, so its values are placeholders.
 */
export function createTestAuth(config: TestAuthConfig) {
  return createAuth({
    ...config,
    google: { clientId: "test-client-id", clientSecret: "test-client-secret" },
    plugins: [testUtils()],
  });
}

export async function getTestHelpersFor(config: TestAuthConfig): Promise<TestHelpers> {
  return (await createTestAuth(config).$context).test;
}

let cachedHelpers: Promise<TestHelpers> | undefined;

/** Helpers for integration tests, on the Neon `test` branch with a random secret per run. */
export function getTestHelpers(): Promise<TestHelpers> {
  cachedHelpers ??= getTestHelpersFor({
    db: createTestDb(),
    secret: randomBytes(32).toString("hex"),
    baseURL: "http://localhost:3000",
  });
  return cachedHelpers;
}

/** Saves `count` users with unique `test-…@example.test` emails. Delete them with `deleteTestUsers`. */
export async function createTestUsers(count: number, helpers?: TestHelpers): Promise<User[]> {
  const test = helpers ?? (await getTestHelpers());
  return Promise.all(
    Array.from({ length: count }, () =>
      test.saveUser(test.createUser({ email: `test-${randomUUID()}@example.test` })),
    ),
  );
}

/** Deletes users; their sessions, accounts and settings go with them (on delete cascade). */
export async function deleteTestUsers(userIds: string[], helpers?: TestHelpers): Promise<void> {
  const test = helpers ?? (await getTestHelpers());
  await Promise.all(userIds.map((id) => test.deleteUser(id)));
}
