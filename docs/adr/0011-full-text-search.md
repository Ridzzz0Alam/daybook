# 0011: Postgres full-text search, language-neutral

- **Status:** accepted
- **Date:** 2026-12-22
- **Deciders:** owner, Claude Opus 5.6 (draft)

## Context

Search covers titles and notes, finds words by their beginning, ignores case and accents, and must work in any language
the user writes. It runs on Neon's free tier with about 10,000 tasks.

## Options considered

1. **Full-text search with a language's word forms** (`english`). Finds "invoices" for "invoice". Cons: wrong for other
   languages, and it drops common words such as "the".
2. **Full-text search without word forms** (`simple`), plus the `unaccent` dictionary. The same in every language.
   Cons: "ran" does not find "run".
3. **Trigram index** (`pg_trgm`). Also finds the middle of words and forgives typos. Cons: a larger index, weak on words
   shorter than three letters, and no title-before-notes weighting of its own.
4. **A separate search service.** Cons: another system to run and keep in step, for one user.

## Decision

Option 2. A text search configuration named `daybook` copies `simple` and removes accents. A generated column holds the
words of title (weight A) and notes (weight B), with a GIN index. Results with a match in the title come first, then the
newest tasks.

## Consequences

- Postgres keeps the search column in step with the text; no code can forget to.
- Changing the configuration later means rebuilding the column.
- The middle of a word is not found, and typos are not forgiven.
- Postgres reads some words joined by punctuation as one: a path (`milk/eggs`), an e-mail address, a web address. Then only
  the beginning of the whole is found (found in 003-T10). So since migration 0004 (003-T11a) ASCII punctuation becomes spaces
  before Postgres splits the text, in the column and in the search. A joined search finds its parts next to each other, in
  that order. A letter and a digit stay together: "1.2" does not find "v1.2".
- A search that matches most tasks reads the table instead of the index. With 9,800 matches this took 8 ms.

## What would change our mind

The user often failing to find things because of typos or word forms. `pg_trgm` could then be added next to this.
