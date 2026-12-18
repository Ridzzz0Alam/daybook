"use client";

import { useState } from "react";
import { requestServerError } from "./request-server-error";

export function ErrorTestButtons() {
  const [serverResult, setServerResult] = useState("");

  async function triggerServerError() {
    setServerResult(await requestServerError());
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        className="rounded border px-3 py-1"
        onClick={() => {
          // Thrown from an event handler, so React does not catch it and the SDK's global handler reports it.
          throw new Error("Daybook test error from the browser (ERROR_TEST_ENABLED)");
        }}
      >
        Throw a browser error
      </button>
      <button type="button" className="rounded border px-3 py-1" onClick={triggerServerError}>
        Trigger a server error
      </button>
      {/* Mounted from the start so screen readers announce the result when it changes. */}
      <p role="status">{serverResult}</p>
    </div>
  );
}
