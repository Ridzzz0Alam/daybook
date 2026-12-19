import { randomBytes, randomUUID } from "node:crypto";
import { testUtils } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, parseTestDatabaseUrl } from "@/test/test-database";
import { sessions, users } from "../db/schema";
import { createAuth } from "./auth";

const requestHeaders = vi.hoisted(() => ({ current: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders.current }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

// Built before DATABASE_URL is stubbed, since the test-database guard compares the two.
const db = createTestDb();
const secret = randomBytes(32).toString("hex");
// getAuth() reads these, and builds its instance on the test database.
vi.stubEnv("DATABASE_URL", parseTestDatabaseUrl(process.env));
vi.stubEnv("BETTER_AUTH_SECRET", secret);
vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
vi.stubEnv("GOOGLE_CLIENT_ID", "test-client-id");
vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-client-secret");

const { getSession, requireSession } = await import("./session");

// A second instance with the same secret, only to create users and sign their session cookies.
const testAuth = createAuth({
  db,
  secret,
  baseURL: "http://localhost:3000",
  google: { clientId: "test-client-id", clientSecret: "test-client-secret" },
  plugins: [testUtils()],
});
const createdUserIds: string[] = [];

async function signIn() {
  const test = (await testAuth.$context).test;
  const user = test.createUser({ email: `t3-${randomUUID()}@example.test` });
  createdUserIds.push(user.id);
  await test.saveUser(user);
  const { headers, session } = await test.login({ userId: user.id });
  requestHeaders.current = headers;
  return { userId: user.id, sessionId: session.id };
}

beforeEach(() => {
  requestHeaders.current = new Headers();
});

afterAll(async () => {
  for (const id of createdUserIds) await db.delete(users).where(eq(users.id, id));
  vi.unstubAllEnvs();
});

describe("getSession", () => {
  it("returns the signed-in user's id", async () => {
    const { userId } = await signIn();

    expect(await getSession()).toEqual({ userId });
  });

  it("returns null with no session cookie", async () => {
    expect(await getSession()).toBeNull();
  });

  it("returns null once the session row is deleted", async () => {
    const { sessionId } = await signIn();
    await db.delete(sessions).where(eq(sessions.id, sessionId));

    expect(await getSession()).toBeNull();
  });
});

describe("requireSession", () => {
  it("returns the signed-in user", async () => {
    const { userId } = await signIn();

    expect(await requireSession()).toEqual({ userId });
  });

  it("redirects to / when signed out", async () => {
    await expect(requireSession()).rejects.toThrow("redirect:/");
  });
});
