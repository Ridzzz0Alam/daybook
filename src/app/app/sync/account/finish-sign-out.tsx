"use client";

import { useEffect } from "react";
import { finishLeaving } from "./account";

/** On the page for signing in: deletes what a sign-out left behind that was interrupted. Only where nobody has a session. */
export function FinishSignOut() {
  useEffect(() => void finishLeaving(null).catch(reportError), []);
  return null;
}
