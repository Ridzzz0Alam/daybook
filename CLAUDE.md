@AGENTS.md

## Claude-specific notes

The import above loads the shared instructions. Keep project rules in AGENTS.md, not here, so every agent stays in sync.

- Start every session by reading `docs/STATUS.md` and the active spec.
- Use plan mode for anything touching more than one module, the database schema, or auth. Show the plan before editing.
- Use the Context7 MCP server to check current library docs before writing code against a library.
- For **[browser]** tasks, start with `claude --chrome` and follow `docs/runbooks/`. Pause at sign-in pages and
  CAPTCHAs for the human. Ask before any step that creates, deletes or changes a cloud resource the runbook does not list.
- For large reviews or codebase searches, use a subagent so the main context stays focused on the task.
- When the human corrects you on something that applies to every agent, propose an edit to AGENTS.md rather than adding it here.
