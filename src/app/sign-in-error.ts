export const SIGN_IN_CANCELLED_MESSAGE =
  "Google sign-in was cancelled or not allowed for this account.";
export const SIGN_IN_FAILED_MESSAGE = "Sign-in failed. Please try again.";

/** Maps the OAuth callback's error code to plain copy; the raw query value is never shown. */
export function signInErrorMessage(error: string | string[] | undefined): string | null {
  if (error === undefined) return null;
  if (error === "access_denied") return SIGN_IN_CANCELLED_MESSAGE;
  return SIGN_IN_FAILED_MESSAGE;
}
