export type SettingsFieldErrorMessages = {
  timeZone?: string;
  weekStart?: string;
};

export type SaveSettingsResult =
  | { status: "saved" }
  | { status: "invalid"; fieldErrors: SettingsFieldErrorMessages }
  | { status: "error" };

export const SETTINGS_VALIDATION_MESSAGES = {
  timeZone: "Choose a valid IANA time zone.",
  weekStart: "Week start must be Sunday, Monday, or Saturday.",
} as const;

export const SAVE_SETTINGS_ERROR_MESSAGE = "Could not save your settings. Please try again.";
