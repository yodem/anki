# AGENTS.md — Multi-Agent Guidance

## When to use sub-agents

This is a small, focused project. Most changes can be done in a single session without sub-agents. Use parallel agents only when:

- Editing `src/` files and `scripts/` files simultaneously where changes are independent.
- Writing tests for multiple modules at once.

## Repo layout for agents

```
CLAUDE.md              ← read this first for project conventions
src/
  txt-processor.ts     ← document parsing (interfaces + logic)
  anki-client.ts       ← AnkiConnect API + note formatting
  gemini-client.ts     ← Gemini proxy HTTP client
  logger.ts            ← shared logging (read-only, rarely needs changes)
scripts/
  process.ts           ← main pipeline (orchestrates the above)
  retry-paragraphs.ts  ← single-file retry with backoff
  check-anki.ts        ← diagnostic (pre-existing type errors, ignore)
  test-anki.ts         ← diagnostic (pre-existing type errors, ignore)
docs/                  ← source text corpus; do not modify unless adding content
```

## Shared interfaces — single source of truth

All core types live in `src/txt-processor.ts`:

- `DocumentMeta` — thinker, work, chapter, domain
- `ParsedDocument` — meta + paragraphsWithExtra (includes subDeck)
- `ParagraphWithMeta` — flattened paragraph with all metadata

`src/anki-client.ts` exports:

- `GeneratedFlashcard`, `AnkiNote`, `AddNoteResult`

Do **not** duplicate these types. Import from their canonical locations.

## Coordination rules

1. **One writer per file.** If two agents need to touch the same file, serialize those edits — do not attempt concurrent writes.
2. **Read before edit.** Every agent must read a file before proposing changes to it.
3. **Type-check after changes.** Run `bun run check` after any edit. Pre-existing errors are in `check-anki.ts` and `test-anki.ts` only — any new error is a regression.
4. **Do not restart the Gemini proxy or Anki.** These are external services. Code changes never require restarting them.
5. **Cache is append-only.** The `.cache/` directory accumulates JSON files. Never delete cache entries — they serve as an audit trail.

## Typical agent split

| Agent responsibility | Files |
|---------------------|-------|
| Parsing / document layer | `src/txt-processor.ts` |
| Anki integration | `src/anki-client.ts` |
| AI generation | `src/gemini-client.ts` |
| Pipeline orchestration | `scripts/process.ts`, `scripts/retry-paragraphs.ts` |
