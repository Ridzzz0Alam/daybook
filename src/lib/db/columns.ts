import { customType, timestamp, uuid } from "drizzle-orm/pg-core";

/** Columns that the lists, tasks and tags tables share. */
export const instant = (name: string) => timestamp(name, { withTimezone: true });

export const timestamps = {
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Both are set or both are null. Rows deleted together share `deletion_id`, the id of the item the user deleted. */
export const softDelete = {
  deletedAt: instant("deleted_at"),
  deletionId: uuid("deletion_id"),
};

/** A fractional index key (ADR 0010). The keys sort by byte, which the database's own collation does not do. */
export const positionKey = customType<{ data: string }>({ dataType: () => 'text COLLATE "C"' });

export const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
