/**
 * Switch for the error-test page and route, used to prove that server and browser errors reach Better Stack
 * (spec 001, T7). Server-only and read per request, so flipping it in Vercel needs no rebuild of client code.
 * Off unless set to exactly "true"; every other value means both endpoints answer 404.
 */
export function isErrorTestEnabled(): boolean {
  return process.env.ERROR_TEST_ENABLED === "true";
}
