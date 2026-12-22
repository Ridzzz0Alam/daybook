export const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring";

/** For rows in the sidebar, whose edges would cut off an outline outside them. */
export const insetFocusRing =
  "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus-ring";

export const sidebarRow = `flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg px-3 text-left text-sm lg:min-h-10 ${insetFocusRing}`;

export const secondaryButton = `inline-flex h-11 items-center justify-center rounded-lg border border-border-control px-4 text-sm font-medium hover:bg-surface-hover lg:h-10 ${focusRing}`;

export const primaryButton = `inline-flex h-11 items-center justify-center rounded-lg bg-accent-primary px-4 text-sm font-medium text-accent-primary-ink lg:h-10 ${focusRing}`;

export const dangerButton = `inline-flex h-11 items-center justify-center rounded-lg bg-danger-solid px-4 text-sm font-medium text-white lg:h-10 ${focusRing}`;

export const busyStyle = "aria-busy:cursor-wait aria-busy:opacity-70";
