export const DEFAULT_TIME_ZONE = "UTC";
export const DEFAULT_WEEK_START = 1;

export const WEEK_STARTS = [0, 1, 6] as const;
export type WeekStart = (typeof WEEK_STARTS)[number];

export type Settings = {
  timeZone: string;
  weekStart: WeekStart;
  /** False until a time zone is stored (detected or chosen); the detector uses this to decide whether to run. */
  timeZoneStored: boolean;
};

export type SettingsRow = {
  timeZone: string | null;
  weekStart: number;
};

export const DEFAULT_SETTINGS: Settings = {
  timeZone: DEFAULT_TIME_ZONE,
  weekStart: DEFAULT_WEEK_START,
  timeZoneStored: false,
};

/**
 * Any IANA name `Intl.DateTimeFormat` accepts, stored as received (no normalising). It also accepts offsets such
 * as "+05:30"; those are refused, because they ignore daylight saving time and Postgres reads their sign reversed.
 */
export function isValidTimeZone(value: string): boolean {
  if (typeof value !== "string" || !/^[a-z]/i.test(value)) return false;
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Parses a week start from a form string or number into the `Date#getDay` values the table allows. */
export function parseWeekStart(value: unknown): WeekStart | null {
  if (value === 0 || value === 1 || value === 6) return value;
  if (value === "0") return 0;
  if (value === "1") return 1;
  if (value === "6") return 6;
  return null;
}

/** Turns a database row into settings, falling back to UTC and Monday when the row or zone is missing. */
export function resolveSettings(row: SettingsRow | undefined): Settings {
  if (!row) return { ...DEFAULT_SETTINGS };
  const weekStart = parseWeekStart(row.weekStart) ?? DEFAULT_WEEK_START;
  if (row.timeZone === null) {
    return { timeZone: DEFAULT_TIME_ZONE, weekStart, timeZoneStored: false };
  }
  return { timeZone: row.timeZone, weekStart, timeZoneStored: true };
}

/** "UTC" first, then IANA names alphabetically, plus valid extra names such as a stored or browser alias. */
export function buildTimeZoneOptions(
  supportedTimeZones: readonly string[],
  extraTimeZones: readonly string[] = [],
): string[] {
  const zones = new Set<string>();
  for (const zone of supportedTimeZones) {
    if (zone !== DEFAULT_TIME_ZONE) zones.add(zone);
  }
  for (const zone of extraTimeZones) {
    if (zone !== DEFAULT_TIME_ZONE && isValidTimeZone(zone)) zones.add(zone);
  }
  return [DEFAULT_TIME_ZONE, ...[...zones].sort()];
}
