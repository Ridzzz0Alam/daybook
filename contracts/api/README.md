# Public API (v1), outline

`openapi.yaml` in this folder will be **generated** from the server's Zod schemas in Phase 7. Never edit it by hand.
This page lists what v1 is expected to cover so the native app plans can refer to it.

## Conventions

- Base path `/api/v1`, JSON, UTF-8. Times are RFC 3339 in UTC (`2026-12-17T21:00:00Z`); time zones are IANA names.
- IDs are UUIDv7 strings. Clients may create IDs offline.
- Auth: `Authorization: Bearer <token>` (session token from native sign-in, or a personal access token).
- Pagination: `?limit=` and `?cursor=`; responses include `nextCursor` (null at the end).
- Writes accept an `Idempotency-Key` header; repeating a key returns the original result.
- Errors: `{ "error": { "code": "string", "message": "string", "details": {} } }` with a matching HTTP status.
- Rate limits: `429` with `Retry-After`.

## Resources (planned)

| Resource | Endpoints |
|---|---|
| Me | `GET /me`, `PATCH /me/settings` (time zone, week start) |
| Lists | `GET/POST /lists`, `GET/PATCH/DELETE /lists/{id}` |
| Tasks | `GET/POST /tasks` (filters: list, tag, due range, status), `GET/PATCH/DELETE /tasks/{id}`, `POST /tasks/{id}/complete` |
| Tags | `GET/POST /tags`, `PATCH/DELETE /tags/{id}` |
| Reminders | nested under tasks: `GET/POST /tasks/{id}/reminders`, `DELETE /reminders/{id}` |
| Habits | `GET/POST /habits`, `POST /habits/{id}/checkins` |
| Focus | `GET/POST /focus-sessions` |
| Devices | `POST /devices` (register for push; includes `handlesRemindersLocally` so the server skips duplicate reminder pushes), `DELETE /devices/{id}` |
| Tokens | `GET/POST /tokens`, `DELETE /tokens/{id}` (personal access tokens, web only) |
| Webhooks | `GET/POST /webhooks`, `DELETE /webhooks/{id}` |

Apps use `/api/sync/*` (see `../sync-protocol.md`) for their own data, and `/api/v1` for everything else and for
integrations.
