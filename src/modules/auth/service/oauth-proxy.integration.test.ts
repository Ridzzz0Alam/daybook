import { randomBytes, randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb, type Db } from "@/lib/db/client";
import { parseAuthEnv } from "@/lib/env";
import { createTestDb } from "@/test/test-database";
import { accounts, sessions, users } from "../db/schema";
import { createAuth, type Auth } from "./auth";
import { deploymentOptions } from "./auth-options";

/**
 * Preview sign-in through production's callback (ADR 0006), with both deployments simulated in one process.
 * Only Google is faked: its consent page is skipped and its token endpoint is answered here.
 */
const PRODUCTION = "https://daybook.example.test";
const BRANCH_HOST = "daybook-git-topic-ridzzz0alams-projects.vercel.app";
const DEPLOYMENT_HOST = "daybook-abc123-ridzzz0alams-projects.vercel.app";
const PREVIEW = `https://${BRANCH_HOST}`;
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

const testDb = createTestDb();
// Every query on it fails, so a passing sign-in proves that production's database was not needed.
const unreachableDb = createDb("postgresql://user:pass@production.invalid/daybook");

const proxySecret = randomBytes(32).toString("hex");
const createdEmails: string[] = [];
let profile: { sub: string; email: string };
let tokenRequests: URLSearchParams[];

function deploy(db: Db, variables: Record<string, string>): Auth {
  const env = parseAuthEnv({
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    OAUTH_PROXY_SECRET: proxySecret,
    GOOGLE_CLIENT_ID: "test-client-id",
    GOOGLE_CLIENT_SECRET: "test-client-secret",
    ...variables,
  });
  return createAuth({
    db,
    secret: env.BETTER_AUTH_SECRET,
    ...deploymentOptions(env),
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      getUserInfo: async () => ({
        user: { email: profile.email, name: "Test User", emailVerified: true },
        data: {
          ...profile,
          iss: "https://accounts.google.com",
          aud: "test-client-id",
          azp: "test-client-id",
          email_verified: true,
          name: "Test User",
          given_name: "Test",
          family_name: "User",
          picture: "https://example.test/avatar.png",
          iat: 0,
          exp: 0,
        },
      }),
    },
  });
}

const deployProduction = (db: Db) => deploy(db, { VERCEL_ENV: "production", BETTER_AUTH_URL: PRODUCTION });
const deployPreview = (variables: Record<string, string> = {}) =>
  deploy(testDb, {
    VERCEL_ENV: "preview",
    VERCEL_URL: DEPLOYMENT_HOST,
    VERCEL_BRANCH_URL: BRANCH_HOST,
    VERCEL_PROJECT_PRODUCTION_URL: new URL(PRODUCTION).host,
    ...variables,
  });

/** The request the sign-in button sends from `origin`. */
function signInRequest(origin: string, { from = origin, callbackURL = "/app" } = {}): Request {
  return new Request(`${origin}/api/auth/sign-in/social`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: from },
    body: JSON.stringify({ provider: "google", callbackURL, errorCallbackURL: `${from}/` }),
  });
}

/** Starts sign-in and returns the Google URL the browser is sent to. */
async function startSignIn(auth: Auth, origin: string): Promise<URL> {
  const response = await auth.handler(signInRequest(origin));
  expect(response.status).toBe(200);
  const { url } = (await response.json()) as { url: string };
  return new URL(url);
}

/** Google sending the browser back to the registered redirect URI. */
function googleReturn(googleUrl: URL, answer: Record<string, string>): Request {
  const url = new URL(googleUrl.searchParams.get("redirect_uri") ?? "");
  url.search = new URLSearchParams({ state: googleUrl.searchParams.get("state") ?? "", ...answer }).toString();
  return new Request(url);
}

/** Where a redirect sends the browser, resolved as the browser does it: against the URL it requested. */
async function follow(auth: Auth, request: Request): Promise<{ location: URL; cookies: string[] }> {
  const response = await auth.handler(request);
  expect(response.status).toBe(302);
  return {
    location: new URL(response.headers.get("location") ?? "", request.url),
    cookies: response.headers.getSetCookie(),
  };
}

const sessionCookie = (cookies: string[]) =>
  cookies.find((cookie) => cookie.startsWith("__Secure-better-auth.session_token="));

const savedUsers = () => testDb.select().from(users).where(eq(users.email, profile.email));

beforeEach(() => {
  profile = { sub: randomBytes(10).toString("hex"), email: `t8-${randomUUID()}@example.test` };
  createdEmails.push(profile.email);
  tokenRequests = [];
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== GOOGLE_TOKEN_URL) return realFetch(input, init);
    tokenRequests.push(new URLSearchParams(String(init?.body)));
    return Response.json({ access_token: "google-access-token", id_token: "google-id-token", expires_in: 3600 });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

afterAll(async () => {
  await testDb.delete(users).where(inArray(users.email, createdEmails));
});

describe("sign-in on a preview", () => {
  it.each([BRANCH_HOST, DEPLOYMENT_HOST])(
    "goes through production's callback and lands on /app of the preview at %s",
    async (host) => {
      const origin = `https://${host}`;
      const production = deployProduction(unreachableDb);
      const preview = deployPreview();

      const googleUrl = await startSignIn(preview, origin);
      expect(googleUrl.searchParams.get("redirect_uri")).toBe(`${PRODUCTION}/api/auth/callback/google`);

      const handOver = await follow(production, googleReturn(googleUrl, { code: "google-code" }));
      expect(handOver.location.origin).toBe(origin);
      expect(sessionCookie(handOver.cookies)).toBeUndefined();
      expect(tokenRequests.map((body) => body.get("redirect_uri"))).toEqual([
        `${PRODUCTION}/api/auth/callback/google`,
      ]);

      const done = await follow(preview, new Request(handOver.location));
      expect(done.location.href).toBe(`${origin}/app`);

      const cookie = sessionCookie(done.cookies);
      expect(cookie).toMatch(/; HttpOnly/i);
      expect(cookie).toMatch(/; Secure/i);
      expect(cookie).toMatch(/; SameSite=Lax/i);
      const [user] = await savedUsers();
      const session = await preview.api.getSession({
        headers: new Headers({ host, cookie: cookie?.split(";")[0] ?? "" }),
      });
      expect(session?.user.id).toBe(user.id);
      expect(await testDb.select().from(sessions).where(eq(sessions.userId, user.id))).toHaveLength(1);
      const [account] = await testDb.select().from(accounts).where(eq(accounts.userId, user.id));
      expect(account).toMatchObject({ providerId: "google", accountId: profile.sub, idToken: null });
      expect(account.accessToken).not.toContain("google-access-token");
    },
  );

  it("returns to the preview's landing when the user cancels at Google", async () => {
    const googleUrl = await startSignIn(deployPreview(), PREVIEW);

    const { location } = await follow(
      deployProduction(unreachableDb),
      googleReturn(googleUrl, { error: "access_denied" }),
    );

    expect(location.href).toBe(`${PREVIEW}/?error=access_denied`);
    expect(tokenRequests).toHaveLength(0);
  });

  it("refuses a hand-over older than a minute", async () => {
    const preview = deployPreview();
    const googleUrl = await startSignIn(preview, PREVIEW);
    const { location } = await follow(
      deployProduction(unreachableDb),
      googleReturn(googleUrl, { code: "google-code" }),
    );

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 61_000 });
    const late = await follow(preview, new Request(location));

    expect(late.location.href).toBe(`${PREVIEW}/?error=payload_expired`);
    expect(await savedUsers()).toHaveLength(0);
  });

  it("refuses a hand-over that was already used", async () => {
    const preview = deployPreview();
    const googleUrl = await startSignIn(preview, PREVIEW);
    const { location } = await follow(
      deployProduction(unreachableDb),
      googleReturn(googleUrl, { code: "google-code" }),
    );
    await follow(preview, new Request(location));

    const replay = await follow(preview, new Request(location));

    expect(replay.location.href).toBe(`${PREVIEW}/?error=state_mismatch`);
    expect(sessionCookie(replay.cookies)).toBeUndefined();
  });
});

describe("a foreign host", () => {
  it.each(["https://evil.test", "https://daybook-other-ridzzz0alams-projects.vercel.app", PRODUCTION])(
    "cannot use a preview as %s",
    async (origin) => {
      await expect(deployPreview().handler(signInRequest(origin))).rejects.toThrow("not in the allowed hosts list");
    },
  );

  it("cannot start sign-in on a preview from its own page", async () => {
    const response = await deployPreview().handler(signInRequest(PREVIEW, { from: "https://evil.test" }));

    expect(response.status).toBe(403);
  });

  it("cannot be the page a preview returns to", async () => {
    const response = await deployPreview().handler(
      signInRequest(PREVIEW, { callbackURL: "https://evil.test/app" }),
    );

    expect(response.status).toBe(403);
  });

  it("without the proxy secret gets nothing from production, and Google is never asked for tokens", async () => {
    const foreign = deployPreview({
      VERCEL_URL: "foreign.example.test",
      VERCEL_BRANCH_URL: "",
      OAUTH_PROXY_SECRET: randomBytes(32).toString("hex"),
    });
    const googleUrl = await startSignIn(foreign, "https://foreign.example.test");

    const { location } = await follow(
      deployProduction(testDb),
      googleReturn(googleUrl, { code: "google-code" }),
    );

    expect(location.origin + location.pathname).toBe(`${PRODUCTION}/`);
    expect(location.searchParams.get("error")).toBe("state_mismatch");
    expect(tokenRequests).toHaveLength(0);
  });

  it("holding the proxy secret is not stopped by production's origin pattern (ADR 0006)", async () => {
    const foreign = deployPreview({ VERCEL_URL: "foreign.example.test", VERCEL_BRANCH_URL: "" });
    const googleUrl = await startSignIn(foreign, "https://foreign.example.test");

    const { location } = await follow(
      deployProduction(unreachableDb),
      googleReturn(googleUrl, { code: "google-code" }),
    );

    expect(location.origin).toBe("https://foreign.example.test");
  });
});

describe("sign-in on production", () => {
  it("goes direct and keeps the state cookie check", async () => {
    const production = deployProduction(testDb);
    const started = await production.handler(signInRequest(PRODUCTION));
    const googleUrl = new URL(((await started.json()) as { url: string }).url);
    const stateCookie = started.headers.getSetCookie()[0]?.split(";")[0] ?? "";
    expect(googleUrl.searchParams.get("redirect_uri")).toBe(`${PRODUCTION}/api/auth/callback/google`);

    const back = googleReturn(googleUrl, { code: "google-code" });
    const otherBrowser = await follow(production, back.clone());
    expect(otherBrowser.location.href).toBe(`${PRODUCTION}/?error=state_mismatch`);

    back.headers.set("cookie", stateCookie);
    const done = await follow(production, back);
    expect(done.location.href).toBe(`${PRODUCTION}/app`);
    expect(sessionCookie(done.cookies)).toBeDefined();
    expect(await savedUsers()).toHaveLength(1);
  });

  it("sends a callback with no sign-in state to the landing, not to Better Auth's error page", async () => {
    const { location } = await follow(
      deployProduction(testDb),
      new Request(`${PRODUCTION}/api/auth/callback/google?code=google-code`),
    );

    expect(location.href).toBe(`${PRODUCTION}/?error=state_not_found`);
  });
});
