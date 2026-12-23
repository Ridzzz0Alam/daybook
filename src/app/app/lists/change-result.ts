export type ChangeResult = "saved" | "invalid" | "not_found" | "duplicate";

export const NAME_ERROR_MESSAGE = "Name must be between 1 and 100 characters.";
export const TAG_NAME_ERROR_MESSAGE = "Tag name must be between 1 and 50 characters.";
export const DUPLICATE_ERROR_MESSAGE = "A tag with that name already exists.";
export const CHANGE_ERROR_MESSAGE = "Could not save change. Please try again.";
export const GONE_ERROR_MESSAGE = "This is no longer available. It may have been removed in another tab.";
