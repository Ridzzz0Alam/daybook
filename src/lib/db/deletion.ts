/** Where the next page of the trash starts: after this item. Lists and tasks share one order: `deleted_at` down, `id` up. */
export type DeletionCursor = { deletedAt: Date; id: string };
