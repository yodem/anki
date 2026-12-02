# CLAUDE.md — Anki Flashcard Generator

## Project Overview

TypeScript/Bun project that generates Anki flashcards from structured philosophy text files using a Gemini AI proxy. Cards are added to Anki via the AnkiConnect HTTP API.

## Runtime & Tooling

- **Runtime:** Bun (not Node.js — never use `node`, `npm`, or `npx`)
- **Language:** TypeScript 5, strict mode
- **Type check:** `bun run check` (`tsc --noEmit`)
- **Main entry:** `bun run process` → `scripts/process.ts`

## Key Constraints

1. Never introduce `node` or `npm` commands. Everything goes through `bun`.
2. Do not add dependencies without explicit approval — the project intentionally keeps deps minimal (`elysia`, `mammoth`, `@types/bun`).
3. AnkiConnect runs on `http://127.0.0.1:8765`. The Gemini proxy defaults to `http://localhost:4000`. Neither is available during development/CI — do not write code that requires them at import time.
4. Text files in `docs/` use Hebrew (UTF-8). Deck names, metadata, and file names are in Hebrew. Be careful with RTL text in string manipulation.
5. The `Academic Philosophy` Anki note type has exactly these fields: `Front`, `Back`, `Context_Logic`, `Source_Snippet`, `Thinker_Work`. Do not change the field set without updating Anki manually first.

## Architecture

```
docs/*.txt          →  txt-processor.ts   (parse [Meta] + [Content])
                    →  gemini-client.ts   (POST to proxy, domain routing)
                    →  anki-client.ts     (AnkiConnect API, deck creation, note insertion)
```

### Document format (`docs/*.txt`)

```
[Meta]
thinker: <name>
work: <title>
chapter: <section>                    # optional
domain: <routing-domain>              # optional; inferred from thinker if omitted
parent-deck: <parent_deck_name>       # optional; overrides PARENT_DECK env var

[Content]
paragraph text here...

---                                   # normal separator
paragraph text here...

---+                                  # separator — marks this paragraph for extra flashcards

[[SUBDECK - custom name]]             # optional: places this paragraph's cards in a custom subdeck
paragraph text here...
```

- `[[SUBDECK - ...]]` and `[[SUB_DECK - ...]]` are both recognised (case-insensitive).
- The marker must appear as its own line inside a paragraph (after the separator). It is stripped from the paragraph text before sending to Gemini.
- `parent-deck:` in meta determines the root parent deck for all cards in the document. If not specified, falls back to the `PARENT_DECK` env var (default: `פילוסופיה פוליטית`).
- Without a subdeck marker, the paragraph lands in the auto-generated subdeck: `ParentDeck::thinker-work-chapter`.
- The subdeck marker applies only to the paragraph it appears in; it does **not** carry forward to subsequent paragraphs.

### Subdeck hierarchy

Anki uses `::` as the parent/child separator. `ensureDeck()` in `anki-client.ts` creates the parent deck before the full path.

Default subdeck: `<PARENT_DECK>::<thinker>-<work>-<chapter>`
Custom subdeck:  `<PARENT_DECK>::<custom name from marker>`

### Domain routing

`gemini-client.ts` POSTs to `/anki/philosophy/<domain>`. Domain inference:

| Thinker | Domain |
|---------|--------|
| קאנט / Kant | `kant` |
| everything else | `political` |

Set `domain:` explicitly in `[Meta]` to override.

### Caching

Generated flashcards are cached as JSON in `.cache/` before being sent to Anki. Each cache entry includes `paragraph`, `meta`, `extraCards`, `subDeck`, `flashcards`, and `timestamp`.

### Retry flow

`scripts/retry-paragraphs.ts` re-processes specific paragraphs by index with exponential backoff. It honours `subDeck` from the parsed document.

## Common Tasks

| Task | Command |
|------|---------|
| Process all docs | `bun run process` |
| Process with custom deck | `bun run scripts/process.ts "My Deck"` |
| Retry specific paragraphs | `bun run scripts/retry-paragraphs.ts "<filename>" <idx1> [idx2...]` |
| Check Anki connection | `bun run scripts/check-anki.ts` |
| Type-check | `bun run check` |

## What to touch vs. avoid

- **Safe to edit:** anything under `src/` and `scripts/`.
- **Do not edit** `docs/*.txt` files unless you are adding new source material — these are the raw input corpus.
- **Pre-existing type errors** exist in `scripts/check-anki.ts` and `scripts/test-anki.ts` (untyped `fetch` response). These are unrelated diagnostic scripts; do not chase them unless asked.
