import { boolean, index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

/*
 * Better Auth's core tables (users, sessions, accounts, verifications), matching what its CLI generates for
 * 1.7.30 with these changes: plural names, `timestamptz` everywhere (AGENTS.md: instants in UTC), no database
 * default for ids (every id is a UUIDv7 from `src/lib/ids/uuidv7.ts`, so a missing generator fails loudly
 * instead of writing a v4), and a unique (provider_id, account_id) so one Google account maps to one row.
 * Better Auth's own queries on these tables are the second exception to userId scoping (ARCHITECTURE.md).
 */

const instant = (name: string) => timestamp(name, { withTimezone: true });

const timestamps = {
  createdAt: instant("created_at").notNull().defaultNow(),
  updatedAt: instant("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const users = pgTable("users", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  ...timestamps,
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: instant("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    ...timestamps,
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    // Encrypted by Better Auth before they are stored (`account.encryptOAuthTokens`).
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    // Always null: Better Auth would store the id token unencrypted, so `createAuth()` drops it.
    idToken: text("id_token"),
    accessTokenExpiresAt: instant("access_token_expires_at"),
    refreshTokenExpiresAt: instant("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    ...timestamps,
  },
  (table) => [
    unique("accounts_provider_id_account_id_key").on(table.providerId, table.accountId),
    index("accounts_user_id_idx").on(table.userId),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: instant("expires_at").notNull(),
    ...timestamps,
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/** The adapter's schema map; its keys are the plural model names Better Auth asks for (`usePlural`). */
export const authSchema = { users, sessions, accounts, verifications };
