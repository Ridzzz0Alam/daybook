import { randomUUID } from "node:crypto";
import type { NextConfig } from "next";

/**
 * With the copy on the device, a page has to know its build: the service worker keeps the files of a build as long as a page of it is open.
 * It is in the environment because a build reads this file in several processes, and all need the same.
 */
const buildId = process.env.DEVICE_COPY_ENABLED === "true" ? (process.env.DAYBOOK_BUILD_ID ??= randomUUID()) : null;

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  cacheComponents: true,
  partialPrefetching: true,
  ...(buildId && { generateBuildId: () => buildId, env: { NEXT_PUBLIC_BUILD_ID: buildId } }),
  // Every visit asks for it again, so that a new version, or the end of the worker, arrives at once.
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
