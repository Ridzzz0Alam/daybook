/**
 * Asks the server route to throw, and describes the outcome for the page. A failed request is caught, so the
 * browser SDK does not report it as a browser error while the server error is being tested.
 */
export async function requestServerError(fetchImpl: typeof fetch = fetch): Promise<string> {
  try {
    const response = await fetchImpl("/api/debug/error-test", { method: "POST" });
    return `Server answered ${response.status}`;
  } catch {
    return "Request failed";
  }
}
