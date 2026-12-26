# src/modules/sync: push, pull and merging

How devices that were offline come to hold the same. Read `contracts/sync-protocol.md` first: it has the rules, and every app depends on them.

## Where to start
- `domain/hlc.ts` and `domain/merge.ts`: clocks, and which change wins. Pure, with shared cases in `contracts/test-vectors/`.
- `service/push.ts`: one transaction for each change. `service/apply.ts`: what a change does. `service/pull.ts`: what changed since a cursor.
- `domain/store.ts`: what `lists`, `tags` and `tasks` offer in their `service/sync.ts`. Occurrences: `tasks/service/sync-actions.ts`.
- The browser's side, with the outbox: `src/app/app/sync/`.

## Traps
- **Triggers in the database write `sync_changes` and `sync_counters`** (`drizzle/0007_sync.sql`). You do not see that in TypeScript. A new synced table needs three
  triggers, a kind in `domain/protocol.ts` and a case in `db/triggers.integration.test.ts`.
- The number is given at the commit. Inside the transaction `seq` is null.
- What the server changes because of a change gets the clock of that change (`stampTasks`). Forget it, and an older change that arrives later wins.
- Sync also changes things in the trash. Most queries of the other modules do not: use those in `db/sync-queries.ts`.
- A refused change must leave nothing behind, so `apply.ts` runs in a savepoint. Return a refusal; do not catch it.
- What a change does is also in `src/app/app/sync/predict/`, for the screen. Change both; `service/prediction.integration.test.ts` compares them.
- After a change here, run that and the simulator with other seeds too: `SYNC_SEEDS=100,101,102`.
