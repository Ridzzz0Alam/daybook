# src/lib: shared infrastructure

No rules of the domain here, and nothing that belongs to one module only.

- `env.ts`: checks the environment variables. Read them through it; only the Sentry setup has some of its own. A new one also goes into `.env.example`.
- `db/client.ts`: `getDb()`. `db/schema.ts` has the one table of the app itself; the others are in their modules.
- `db/columns.ts`: columns that tables share. `db/ordering.ts`: positions (ADR 0010). `db/deletion.ts`: the order of the trash.
- `dates/local-date.ts`: days without a time. `dates/zoned.ts`: from and to instants in a zone.
- `ids/uuidv7.ts`: ids. `service-result.ts`: what services return.
- `observability.ts`: errors and logs. `page-query.ts`: the header that `src/proxy.ts` sets.

## Traps
- Only `dates/` may import Temporal (ADR 0013). ESLint refuses it elsewhere.
- Never use the server's local time or zone. A zone is always an argument.
- Position keys sort by byte, so their columns need `positionKey`.
- Never edit a migration that was applied. Change the schema and run `pnpm db:generate`.
