import { describe, expect, it } from "vitest";
import { createDb } from "@/lib/db/client";
import { createAuth } from "./auth";
import { deploymentOptions } from "./auth-options";

const shared = {
  BETTER_AUTH_SECRET: "a".repeat(32),
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "client-secret",
};
const productionURL = "https://daybook.example.test";
const secret = "p".repeat(32);

describe("deploymentOptions", () => {
  it("signs in directly on local, with no proxy and no extra origins", () => {
    const options = deploymentOptions({
      ...shared,
      deployment: "local",
      BETTER_AUTH_URL: "http://localhost:3000",
    });

    expect(options).toEqual({ baseURL: "http://localhost:3000", trustedOrigins: [] });
  });

  describe("production", () => {
    const options = deploymentOptions({
      ...shared,
      deployment: "production",
      BETTER_AUTH_URL: productionURL,
      OAUTH_PROXY_SECRET: secret,
    });
    // Asks Better Auth itself, so its own wildcard rules are what is tested. The database is never queried.
    const auth = createAuth({
      ...options,
      db: createDb("postgresql://user:pass@database.invalid/daybook"),
      secret: shared.BETTER_AUTH_SECRET,
      google: { clientId: shared.GOOGLE_CLIENT_ID, clientSecret: shared.GOOGLE_CLIENT_SECRET },
    });
    const isTrusted = async (origin: string) => (await auth.$context).isTrustedOrigin(origin);

    it("runs the proxy, with itself as the current URL so its own sign-ins go direct", () => {
      expect(options.baseURL).toBe(productionURL);
      expect(options.oauthProxy).toEqual({ productionURL, currentURL: productionURL, secret });
    });

    it.each([
      productionURL,
      "https://daybook-git-feat-002-t8-ridzzz0alams-projects.vercel.app",
      "https://daybook-2d65d7icu-ridzzz0alams-projects.vercel.app",
    ])("trusts itself and this project's previews: %s", async (origin) => {
      expect(await isTrusted(origin)).toBe(true);
    });

    it.each([
      "http://localhost:3000",
      "https://daybook.vercel.app",
      "https://other-abc123-ridzzz0alams-projects.vercel.app",
      "https://daybook-abc123-someone-else.vercel.app",
      "https://daybook-abc123-ridzzz0alams-projects.vercel.app.evil.test",
      "https://evil.test/daybook-abc123-ridzzz0alams-projects.vercel.app",
      "http://daybook-abc123-ridzzz0alams-projects.vercel.app",
    ])("does not trust %s", async (origin) => {
      expect(await isTrusted(origin)).toBe(false);
    });
  });

  describe("preview", () => {
    const env = {
      ...shared,
      deployment: "preview" as const,
      OAUTH_PROXY_SECRET: secret,
      VERCEL_URL: "daybook-abc123-scope.vercel.app",
      VERCEL_BRANCH_URL: "daybook-git-topic-scope.vercel.app",
      VERCEL_PROJECT_PRODUCTION_URL: "daybook.example.test",
    };

    it("allows exactly its branch and deployment hosts, over https, with no fallback", () => {
      const options = deploymentOptions(env);

      expect(options.baseURL).toEqual({
        allowedHosts: ["daybook-git-topic-scope.vercel.app", "daybook-abc123-scope.vercel.app"],
        protocol: "https",
      });
      expect(options.trustedOrigins).toEqual([]);
    });

    it("allows only the deployment host when there is no branch URL", () => {
      expect(deploymentOptions({ ...env, VERCEL_BRANCH_URL: undefined }).baseURL).toMatchObject({
        allowedHosts: ["daybook-abc123-scope.vercel.app"],
      });
    });

    it("signs in through production's callback", () => {
      expect(deploymentOptions(env).oauthProxy).toEqual({ productionURL, secret });
    });
  });
});
