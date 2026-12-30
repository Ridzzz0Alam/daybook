import { isValidTimeZone, parseWeekStart, type Settings } from "@/modules/settings/domain/settings";

/**
 * Who used Daybook last on this device, and the settings that a page needs before it can show a date. The server sends them with each page;
 * the frame, which opens without the server, reads them here. Signing out deletes them.
 */
export type Profile = Settings & { userId: string; locale: string };

const KEY = "daybook-profile";

let known: { text: string | null; profile: Profile | null } = { text: null, profile: null };

function parse(text: string): Profile | null {
  try {
    const stored: unknown = JSON.parse(text);
    if (typeof stored !== "object" || stored === null) return null;
    const { userId, timeZone, weekStart, timeZoneStored, locale } = stored as Record<string, unknown>;
    const start = parseWeekStart(weekStart);
    if (typeof userId !== "string" || typeof timeZone !== "string" || !isValidTimeZone(timeZone) || start === null || typeof locale !== "string") return null;
    return { userId, timeZone, weekStart: start, timeZoneStored: timeZoneStored === true, locale };
  } catch {
    return null;
  }
}

/** The same object as long as nothing changed, as React needs it. */
export function readProfile(): Profile | null {
  let text: string | null = null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    // Storage is switched off. Then there is no copy either.
  }
  if (text !== known.text) known = { text, profile: text === null ? null : parse(text) };
  return known.profile;
}

const listeners = new Set<() => void>();

export function subscribeToProfile(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    // Then Daybook does not open offline.
  }
  for (const listener of [...listeners]) listener();
}

/** Without telling the page, which is about to be left. */
export function dropProfile(userId: string): void {
  if (readProfile()?.userId === userId) localStorage.removeItem(KEY);
}

/** Somebody signed in. Until their own profile is there, the frame must not open what the user before them left. */
export function dropOtherProfile(signedInAs: string): void {
  const profile = readProfile();
  if (profile && profile.userId !== signedInAs) localStorage.removeItem(KEY);
}
