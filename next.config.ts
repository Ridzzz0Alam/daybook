import { randomUUID } from "node:crypto";
import type { NextConfig } from "next";

/**
 * A page has to know its build: the service worker keeps the files of a build as long as a page of it is open.
 * It is in the environment because a build reads this file in several processes, and all need the same.
 */
const buildId = (process.env.DAYBOOK_BUILD_ID ??= randomUUID());

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  cacheComponents: true,
  partialPrefetching: true,
  generateBuildId: () => buildId,
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  // Every visit asks for it again, so that a new version arrives at once.
  headers: async () => [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
