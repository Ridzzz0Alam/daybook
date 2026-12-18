# Daybook

The Daybook server and web app. A personal task manager with lists, Kanban, calendar, repeating tasks, reliable reminders, focus timer, habits,
offline sync and integrations. Built from scratch as a learning and portfolio project.

> Not affiliated with or derived from any existing product's code or design.

## Project docs

| File | What it is |
|---|---|
| [AGENTS.md](AGENTS.md) | Rules every AI coding agent follows (single source of truth) |
| [CLAUDE.md](CLAUDE.md) | Imports AGENTS.md, plus Claude Code notes |
| [.gemini/settings.json](.gemini/settings.json) | Makes Gemini CLI load AGENTS.md and limits its tools (it reviews and designs, writes no code) |
| [docs/PLAN.md](docs/PLAN.md) | Roadmap by phase, with the system design concepts in each |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System design, data model, sync and reminder pipelines |
| [docs/WORKFLOW.md](docs/WORKFLOW.md) | How multiple AI agents build this: spec-driven loop, prompts, handoffs |
| [docs/STATUS.md](docs/STATUS.md) | Current state and handoff log; agents read this first |
| [docs/progress/](docs/progress/) | Per-agent mid-task checkpoints, so paused or out-of-context work can resume |
| [docs/DEVLOG.md](docs/DEVLOG.md) | Problems and decisions, written as interview stories |
| [docs/adr/](docs/adr/) | Architecture decision records |
| [contracts/](contracts/) | API spec, sync protocol, native sign-in and shared test cases used by every Daybook app |
| [docs/runbooks/](docs/runbooks/) | Step-by-step cloud setup, done by Claude Code through Chrome |
| [docs/specs/](docs/specs/) | One folder per feature: spec, plan, tasks |

## Getting started

Setup instructions arrive with spec 001, task T8. Until then, start with `docs/STATUS.md`.
