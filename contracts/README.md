# Daybook contracts

The agreement between the Daybook server and every Daybook app (web, desktop, Android, iOS).
Apps never read server code. They build against these files only, so each app can be built months apart
from the others.

| File | What it defines | Status |
|---|---|---|
| [api/README.md](api/README.md) | Public REST API (`/api/v1`); `openapi.yaml` is generated in Phase 7 | outline |
| [sync-protocol.md](sync-protocol.md) | Push and pull messages, cursors, clocks, merge rules | clocks and merge rules final, messages draft |
| [auth-native.md](auth-native.md) | How native apps sign in and keep tokens | outline |
| [test-vectors/](test-vectors/README.md) | Shared input/expected-output cases every client must pass | format defined |
| [CHANGELOG.md](CHANGELOG.md) | Every contract change, with its version | started |

## Versioning

Contracts use semantic versioning, tagged in git as `contracts-vX.Y.Z`.

- **Patch:** wording fixes, new test vectors for existing behaviour.
- **Minor:** additions that old clients can ignore (a new optional field, a new endpoint).
- **Major:** anything an old client would get wrong (removed or renamed fields, changed merge rule). Requires
  the human's approval and a new API version (`/api/v2`) while `/api/v1` keeps working until every app has moved.

Each app records the contracts version it supports in its own `docs/STATUS.md`, and sends it with every request
in a `Daybook-Contracts-Version` header so the server can reject or adapt to old clients.

## How apps use this

1. Pin a tag (for example `contracts-v1.0.0`).
2. Generate API types from `api/openapi.yaml` where the language has a generator (Rust, Kotlin, Swift all do),
   or write them by hand and test them against the spec.
3. Copy or submodule `test-vectors/` and run them in the app's own test suite. All vectors must pass before release.

## Gate

Native apps start only after this folder is tagged **v1.0.0** (end of server Phase 7). Until then, everything
here is a draft and may change freely.
