/** What a server action answers. `position` is there when the change gave the task a new place. */
export type SaveResult = { status: "saved"; position?: string } | { status: "invalid" | "not_found" };
