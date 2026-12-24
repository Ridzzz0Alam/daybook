import { flushSync } from "react-dom";

const isLost = () => document.activeElement === document.body;

/**
 * Runs a change that may take away what has the focus, at once or when the server has answered. Then `fallback` gives the
 * focus to something else.
 */
export function keepFocus(change: () => Promise<unknown>, fallback: () => void): void {
  let done: Promise<unknown> = Promise.resolve();
  flushSync(() => {
    done = change();
  });
  if (isLost()) fallback();
  void done.then(() =>
    // React shows the answer before the next frame.
    requestAnimationFrame(() => {
      if (isLost()) fallback();
    }),
  );
}
