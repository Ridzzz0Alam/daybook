# 0002: Technology stack

- **Status:** accepted
- **Date:** 2026-12-17
- **Deciders:** owner, Claude Opus 5.5 (draft)

## Context

Need a free, modern, widely hired-for stack that supports server rendering, an API, Postgres and Google sign-in.

## Decision

| Concern | Choice | Main reason | Alternative considered |
|---|---|---|---|
| Framework | Next.js (App Router), TypeScript, Tailwind | full-stack in one app, common in job listings | Remix, SvelteKit |
| Database | Neon Postgres | free tier with branching and scale-to-zero, no card needed | Supabase (free projects pause after inactivity) |
| ORM | Drizzle + drizzle-kit | type-safe, SQL-like, first-class Neon driver | Prisma |
| Auth | Better Auth (Google) | open source, runs in-app, stores sessions in our Postgres | Auth.js, Clerk (hosted) |
| Hosting | Vercel Hobby | native Next.js; allowed for non-commercial personal use | Cloudflare Pages/Workers |
| Files | Cloudflare R2 | 10 GB free, no egress fees | Neon object storage (beta) |
| Email | Resend | simple API, 100/day free | Amazon SES |
| Scheduler tick | Cloudflare Workers cron | free, reliable minute-level trigger | GitHub Actions schedule |
| Errors, logs, uptime | Better Stack (Sentry SDK) | free tier covers errors, logs and uptime; see ADR 0004 | Sentry, PostHog, GlitchTip |
| Package manager | pnpm | fast, strict | npm |

## Consequences

- Neon scales to zero: the first request after idle has a short cold start; acceptable for personal use.
- Vercel Hobby forbids commercial use; moving to Pro or Cloudflare is needed if that ever changes.
- Drizzle's major version is moving (docs currently install release candidates); pin versions in `package.json`.

## What would change our mind

Hitting free-tier limits, commercial use, or a library being abandoned.
