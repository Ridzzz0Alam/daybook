<!--
Write this for a person, not a tool. The reader is the project owner, who may read it weeks later.
- Plain sentences. Explain any term a non-developer would not know, or leave it out.
- Say what changed and why it matters, not a list of every file touched (the diff shows that).
- Short: most PRs need 3 to 8 sentences in total above the checklist.
- No agent jargon such as "per review rule 3"; say what actually happens.
-->

## What this changes

<!-- 2 to 4 sentences: what is different after this merges, for the app or for how the project works. -->

## Why

<!-- The problem it solves, in 1 or 2 sentences. -->

## How to check it

<!-- What you can do to see it working, or the commands that prove it and what they showed. -->

## Worth knowing

<!-- Decisions and trade-offs, anything left for later, anything risky. Write "Nothing" if there is none. -->

---

Task: `docs/specs/NNN-name/tasks.md` → TN

- [ ] `pnpm check` passes
- [ ] New tests cover each acceptance criterion
- [ ] Every new query is scoped by `userId`
- [ ] No secrets; any new dependency is explained above
- [ ] ARCHITECTURE.md / ADR / `.env.example` updated if needed
- [ ] `docs/STATUS.md` handoff entry added

Written by (agent/model):
First review and fixes: Claude Code (a self-check if Claude Code wrote it)
Second review: Gemini Neon
Human reads the diff: yes / no (yes when Claude Code wrote it and it touches schema, auth, secrets, sync,
jobs, webhooks or `contracts/`)
