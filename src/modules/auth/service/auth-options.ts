import type { BetterAuthOptions } from "better-auth";
import type { OAuthProxyOptions } from "better-auth/plugins";
import type { AuthEnv } from "@/lib/env";

/**
 * This project's preview hosts, by Vercel scope slug (docs/runbooks/001-cloud-setup.md, part F).
 * Never widen it to `*.vercel.app`: anyone can deploy there.
 */
const PREVIEW_ORIGINS = "https://daybook-*-ridzzz0alams-projects.vercel.app";

export type DeploymentOptions = {
  baseURL: BetterAuthOptions["baseURL"];
  /** Origins trusted besides the ones `baseURL` already gives. */
  trustedOrigins: string[];
  /** Unset where sign-in never goes through production's callback. */
  oauthProxy?: OAuthProxyOptions;
};

/** The auth options that depend on where the app runs (ADR 0006). */
export function deploymentOptions(env: AuthEnv): DeploymentOptions {
  switch (env.deployment) {
    case "local":
      return { baseURL: env.BETTER_AUTH_URL, trustedOrigins: [] };
    case "production":
      return {
        baseURL: env.BETTER_AUTH_URL,
        trustedOrigins: [PREVIEW_ORIGINS],
        oauthProxy: {
          productionURL: env.BETTER_AUTH_URL,
          // Fixed, not read from the request, so production's own sign-ins always go direct and keep the
          // state cookie check, which a proxied sign-in does not have.
          currentURL: env.BETTER_AUTH_URL,
          secret: env.OAUTH_PROXY_SECRET,
        },
      };
    case "preview":
      return {
        // No fallback: a request for any other host fails.
        baseURL: {
          allowedHosts: [env.VERCEL_BRANCH_URL, env.VERCEL_URL].filter((host) => host !== undefined),
          protocol: "https",
        },
        trustedOrigins: [],
        oauthProxy: {
          productionURL: `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`,
          secret: env.OAUTH_PROXY_SECRET,
        },
      };
  }
}
