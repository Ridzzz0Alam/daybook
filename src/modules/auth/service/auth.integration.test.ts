import { randomBytes, randomUUID } from "node:crypto";
import { symmetricDecrypt } from "better-auth/crypto";
import { testUtils, type TestHelpers } from "better-auth/plugins";
import type { GoogleProfile } from "better-auth/social-providers";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/test-database";
import { accounts, sessions, users } from "../db/schema";
import { createAuth } from "./auth";

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// Google is never called: the "id token" is a key into these profiles, and every token is accepted.
const googleProfiles = new Map<string, GoogleProfile>();

const db = createTestDb();
const secret = randomBytes(32).toString("hex");
const config = {
  db,
  secret,
  baseURL: "http://localhost:3000",
  google: {
    clientId: "test-client-id",
    clientSecret: "test-client-secret",
    verifyIdToken: async () => true,
    getUserInfo: async (tokens: { idToken?: string }) => {
      const profile = googleProfiles.get(tokens.idToken ?? "");
      if (!profile) return null;
      return {
        // The account id comes from the profile's `sub`, as with real Google sign-in.
        user: { email: profile.email, name: profile.name, emailVerified: true },
        data: profile,
      };
    },
  },
};
const auth = createAuth({ ...config, plugins: [testUtils()] });

let test: TestHelpers;
const createdEmails: string[] = [];

function newGoogleIdentity(): { idToken: string; profile: GoogleProfile } {
  const now = Math.floor(Date.now() / 1000);
  const profile: GoogleProfile = {
    iss: "https://accounts.google.com",
    aud: "test-client-id",
    azp: "test-client-id",
    sub: randomBytes(10).toString("hex"),
    email: `t3-${randomUUID()}@example.test`,
    email_verified: true,
    name: "Test User",
    given_name: "Test",
    family_name: "User",
    picture: "https://example.test/avatar.png",
    iat: now,
    exp: now + 3600,
  };
  createdEmails.push(profile.email);
  const idToken = `test-id-token-${profile.sub}`;
  googleProfiles.set(idToken, profile);
  return { idToken, profile };
}

function signInWithGoogle(idToken: string, accessToken = "google-access-token") {
  return auth.api.signInSocial({ body: { provider: "google", idToken: { token: idToken, accessToken } } });
}

async function signInAndGetUserId(idToken: string, accessToken?: string): Promise<string> {
  const result = await signInWithGoogle(idToken, accessToken);
  if (!("user" in result) || !result.user) throw new Error("Google sign-in returned no user");
  return result.user.id;
}

beforeAll(async () => {
  test = (await auth.$context).test;
});

afterAll(async () => {
  if (createdEmails.length > 0) {
    // Sessions, accounts and settings go with the user (on delete cascade).
    await db.delete(users).where(inArray(users.email, createdEmails));
  }
});

describe("Google sign-in", () => {
  it("creates one user, one Google account and one session, all with UUIDv7 ids", async () => {
    const { idToken, profile } = newGoogleIdentity();

    const userId = await signInAndGetUserId(idToken);

    const userRows = await db.select().from(users).where(eq(users.email, profile.email));
    const accountRows = await db.select().from(accounts).where(eq(accounts.userId, userId));
    const sessionRows = await db.select().from(sessions).where(eq(sessions.userId, userId));
    expect(userRows).toHaveLength(1);
    expect(accountRows).toHaveLength(1);
    expect(sessionRows).toHaveLength(1);
    expect(accountRows[0]).toMatchObject({ providerId: "google", accountId: profile.sub });
    for (const id of [userId, accountRows[0].id, sessionRows[0].id]) expect(id).toMatch(UUID_V7);
  });

  it("reuses the user and account when the same Google account signs in again", async () => {
    const { idToken, profile } = newGoogleIdentity();

    const firstUserId = await signInAndGetUserId(idToken);
    const secondUserId = await signInAndGetUserId(idToken);

    expect(secondUserId).toBe(firstUserId);
    expect(await db.select().from(users).where(eq(users.email, profile.email))).toHaveLength(1);
    expect(await db.select().from(accounts).where(eq(accounts.userId, firstUserId))).toHaveLength(1);
    expect(await db.select().from(sessions).where(eq(sessions.userId, firstUserId))).toHaveLength(2);
  });

  it("stores the Google access token encrypted, and it decrypts back to the original", async () => {
    const { idToken } = newGoogleIdentity();
    const accessToken = `access-${randomUUID()}`;

    const userId = await signInAndGetUserId(idToken, accessToken);
    const [row] = await db.select().from(accounts).where(eq(accounts.userId, userId));

    expect(row.accessToken).toBeTruthy();
    expect(row.accessToken).not.toContain(accessToken);
    expect(await symmetricDecrypt({ key: secret, data: row.accessToken ?? "" })).toBe(accessToken);
  });

  it("never stores the id token, which Better Auth would keep unencrypted", async () => {
    const { idToken } = newGoogleIdentity();

    const userId = await signInAndGetUserId(idToken);
    await signInAndGetUserId(idToken);
    const [row] = await db.select().from(accounts).where(eq(accounts.userId, userId));

    expect(row.idToken).toBeNull();
  });

  it("leaves no user behind when saving the Google account fails", async () => {
    const { idToken, profile } = newGoogleIdentity();
    let userWasCreated = false;
    const failingAuth = createAuth({
      ...config,
      plugins: [
        {
          id: "fail-account-creation",
          init: () => ({
            options: {
              databaseHooks: {
                account: {
                  create: {
                    before: async () => {
                      userWasCreated = true;
                      throw new Error("account not saved");
                    },
                  },
                },
              },
            },
          }),
        },
      ],
    });

    const signIn = failingAuth.api.signInSocial({ body: { provider: "google", idToken: { token: idToken } } });

    await expect(signIn).rejects.toThrow();
    // The account is saved after the user, so there was a user row to roll back.
    expect(userWasCreated).toBe(true);
    expect(await db.select().from(users).where(eq(users.email, profile.email))).toHaveLength(0);
  });
});

describe("sessions", () => {
  async function signedInUser() {
    const user = test.createUser({ email: `t3-${randomUUID()}@example.test` });
    createdEmails.push(user.email);
    await test.saveUser(user);
    const { headers, session } = await test.login({ userId: user.id });
    return { user, headers, session };
  }

  it("gives test users and sessions UUIDv7 ids too", async () => {
    const { user, session } = await signedInUser();

    expect(user.id).toMatch(UUID_V7);
    expect(session.id).toMatch(UUID_V7);
  });

  it("reads a valid session cookie as that user", async () => {
    const { user, headers } = await signedInUser();

    const result = await auth.api.getSession({ headers });

    expect(result?.user.id).toBe(user.id);
  });

  it("reads an expired session as signed out", async () => {
    const { headers, session } = await signedInUser();
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(sessions.id, session.id));

    expect(await auth.api.getSession({ headers })).toBeNull();
  });

  it("reads a deleted session as signed out on the next request", async () => {
    const { headers, session } = await signedInUser();
    expect(await auth.api.getSession({ headers })).not.toBeNull();

    await db.delete(sessions).where(eq(sessions.id, session.id));

    expect(await auth.api.getSession({ headers })).toBeNull();
  });
});
