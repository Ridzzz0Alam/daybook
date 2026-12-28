import type { ReactNode } from "react";

/** The page around the form, the same from the server and from the device. */
export function SettingsFrame({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Choose how dates and weeks work across Daybook.
      </p>
      {children}
    </div>
  );
}
