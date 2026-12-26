/** A tab that the system has put to sleep may keep the lock. After this, another one takes it: the store keeps two from doing harm. */
const LONGEST_WAIT_MS = 120_000;

/** Runs in one tab at a time. Without an answer: another tab took the lock away, and does the work now. */
export async function alone<Result>(
  name: string,
  run: () => Promise<Result>,
  longestWaitMs = LONGEST_WAIT_MS,
): Promise<Result | undefined> {
  let hasStarted = false;
  const start = () => {
    hasStarted = true;
    return run();
  };
  try {
    return await navigator.locks.request(name, { signal: AbortSignal.timeout(longestWaitMs) }, start);
  } catch (error) {
    const reason = error instanceof DOMException ? error.name : "";
    if (hasStarted && reason === "AbortError") return undefined;
    if (hasStarted || reason !== "TimeoutError") throw error;
    return navigator.locks.request(name, { steal: true }, start);
  }
}
