# 001: Project setup, plan

- **Status:** approved by human
- **Spec:** ./spec.md

## Approach

Scaffold with `create-next-app` (TypeScript, Tailwind, App Router, ESLint, `src/` dir, pnpm). Add Drizzle with the
Neon serverless driver and drizzle-kit. Add Vitest for unit/integration tests and Playwright for e2e. Wire GitHub
Actions and the Vercel GitHub integration. Add the Sentry Next.js SDK pointed at a Better Stack error-tracking endpoint (ADR 0004). Check each tool's current docs first;
flags and setup steps change between versions.

Dashboard work (Neon, Vercel, GitHub, Better Stack) is done first by Claude Code through Chrome, following
`docs/runbooks/001-cloud-setup.md`.

## Modules and files affected

`src/lib/db.ts`, `src/lib/env.ts` (Zod-validated env), `src/app/api/health/route.ts`, `drizzle.config.ts`,
`.github/workflows/ci.yml`, `.env.example`, `.nvmrc`, `package.json` scripts, `README.md`.

## Data changes

Initial migration creating `app_meta(key text primary key, value text, updated_at timestamptz)`.

## API changes

`GET /api/health`.

## System design concepts used

Environment separation and validated config; CI/CD; migrations as code; health checks;
Neon branches for preview databases (stretch: create a Neon branch per git branch in CI).

## Risks and edge cases

- Neon cold start can make the first health check slow: use a timeout and report `503` rather than hanging.
- Never commit `.env.local`; CI uses GitHub secrets.

## Test strategy

Unit test for env validation; integration test for the health route with a reachable and an unreachable db;
one Playwright smoke test that loads the home page.

## ADRs

Uses 0001 and 0002. Adds 0004 (observability).
