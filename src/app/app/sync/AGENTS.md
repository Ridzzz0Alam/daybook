# src/app/app/sync: the copy on the device

Everything the user has, in IndexedDB, with the changes that wait to be sent. It is the only way to save them.
The rules are in `contracts/sync-protocol.md`, clocks and merging in `src/modules/sync/domain/`.

## Where to start
- `device.ts`: what a tab sees and does. `engine.ts`: one sync, first sending, then receiving. `device-store.ts`: every transaction.
- `predict/predict.ts`: the copy with the waiting changes on top, pure. `fields.ts`, `trash.ts` and `occurrences.ts` follow the server step by step.
- `take-over.ts`: when the screens change over to the copy, and what happens to waiting changes if there is none (`../actions/action-gate.ts`). `screen/`: what they show then. `actions/`: what they can change.
- `status/`: what the user sees of it. `notes/`: earlier versions of notes. `account/`: signing out, and who is signed in, for all tabs.
- `offline/`: who used this device last, and the service worker (`scripts/service-worker/`). `src/app/frame/` is the page that opens without the server.
- `sync-provider.tsx`: how the frame and the pages get at the device.

## Traps
- Signing out: `Device.block` stops every tab from writing, and only counts while a tab holds its lock. `daybook-leaving` in `localStorage` says what is
  left to do if it is interrupted. Set it only once nothing of the user has to be kept.
- Tabs share nothing but the database. State that must be right belongs there, not in a field of a class.
- Inside a transaction, wait only for the database. After any other `await` it is over.
- Rows, their cursor and the changes they answer are stored in one transaction, and only if the cursor is still the one that was asked with.
  The lock between tabs saves requests; it is not what keeps the data right.
- An answered change stays in the outbox until a page has come that has it. Otherwise it would vanish from the screen for a moment.
- Another shape of the database needs a new version in `openDeviceDb`, with an upgrade that keeps the outbox.
- `predict/` repeats what the server does (`modules/sync/service/apply.ts` and what it calls). Change both, and run `modules/sync/service/prediction.integration.test.ts`.
- The device cannot know the ids of completed copies before the server has made them (`isGuess`). Send nothing about those rows: the screens show them as `isUnsaved`, only to read.
- An "Undo" needs what `predict` gave for the change that it takes back. Keep all its `undos`, also those that are `null`, and give them to `DeviceStore.add`.
- `actions/` answers like the services of the server (`src/test/server-actions.ts`). Change both, and run `actions/device-actions.integration.test.ts`.
- `window.daybookDevice` is there once the screens show the copy.
- After a change here, run the simulator too (`src/modules/sync/service/simulator.integration.test.ts`): its devices are this code.
