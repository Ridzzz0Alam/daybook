import { describe, expect, it } from "vitest";
import {
  SIGN_IN_CANCELLED_MESSAGE,
  SIGN_IN_FAILED_MESSAGE,
  signInErrorMessage,
} from "./sign-in-error";

describe("signInErrorMessage", () => {
  it("returns nothing when there is no error parameter", () => {
    expect(signInErrorMessage(undefined)).toBeNull();
  });

  it("maps access_denied to the cancelled/not-allowed copy", () => {
    expect(signInErrorMessage("access_denied")).toBe(SIGN_IN_CANCELLED_MESSAGE);
  });

  it("uses the generic copy for any other value", () => {
    expect(signInErrorMessage("server_error")).toBe(SIGN_IN_FAILED_MESSAGE);
    expect(signInErrorMessage("")).toBe(SIGN_IN_FAILED_MESSAGE);
  });

  it("uses the generic copy for repeated parameters", () => {
    expect(signInErrorMessage(["access_denied", "other"])).toBe(SIGN_IN_FAILED_MESSAGE);
  });
});
