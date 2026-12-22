import { afterEach, expect, it, vi } from "vitest";
import { getSession } from "./session";

const PRERENDER_STOP = "prerender stops at headers()";
vi.mock("next/headers", () => ({ headers: () => Promise.reject(new Error(PRERENDER_STOP)) }));

afterEach(() => {
  vi.unstubAllEnvs();
});

// `next build` prerenders `/` and `/app` up to the first request read. Building the auth instance before that
// would make every build need the sign-in variables.
it("reads the request before it needs the sign-in variables", async () => {
  for (const name of ["BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) {
    vi.stubEnv(name, undefined);
  }

  await expect(getSession()).rejects.toThrow(PRERENDER_STOP);
});
