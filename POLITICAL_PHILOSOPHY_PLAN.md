# Political Philosophy → Anki: Implementation Plan

Generate Anki cards for the entire Bar-Ilan "פילוסופיה פוליטית ב" course from
`/Users/yotamfromm/dev/jewish-studies/bar-ilan/political-philosophy/extracted`,
**without** the external gemini-proxy. Card generation becomes native to this repo.

## Architecture: two engines → one card schema → one Anki loader

Every card — regardless of engine — is `{ type, front, back, context_logic, tags }`
(`type ∈ Concept | Argument | Context | Contrast`) and is loaded by the existing
`src/anki-client.ts` into the `Academic Philosophy` note model. Nothing downstream changes.

```
                    ┌─────────────────────────────────────────┐
 extracted/ units → │ GRANULAR engine (Gemini SDK, in-repo)    │ → cards ─┐
   primary texts    │   adaptive density 1–6 cards/paragraph   │          │
   + glossaries     └─────────────────────────────────────────┘          │
                                                                          ├→ anki-client → Anki → AnkiWeb
                    ┌─────────────────────────────────────────┐          │
 whole text +     → │ EAGLE engine (Claude agents + CandleKeep)│ → cards ─┘
   whole lecture    │   thesis / key arguments / contrasts     │
   per unit         │   "bird's-eye" overview cards, run once  │
                    └─────────────────────────────────────────┘
```

## Component 1 — Decouple from gemini-proxy (repo capability, re-runnable)

Files in `/Users/yotamfromm/dev/learning/anki`:

1. `package.json` — add dependency `@google/generative-ai`. Run `bun install`.
2. `src/prompts.ts` (NEW) — port the Hebrew system instruction + message builder
   from the proxy's `base/service.ts` (lines 158–278). Change binary
   standard/extra density to **adaptive**: instruct the model to judge each
   passage's importance and emit **1–2 cards for minor passages, 3–6 for
   dense/important ones** (honor `extraCards` as a "lean deep" hint). Keep the
   strict "return clean JSON only" rules and the Hobbes example.
3. `src/gemini-client.ts` — replace the `fetch(proxyUrl)` body with a direct
   `@google/generative-ai` call (`gemini-2.5-pro`, key from
   `process.env.GEMINI_API_KEY`). **Keep the exported `generateFlashcards(...)`
   signature and the meta-tagging block (lines 74–86) intact** so `process.ts`
   is untouched. Parse with a `cleanResponseText` equivalent (strip ```json
   fences) then `JSON.parse`. Drop the bible branch (not used here) or keep it
   inert.
4. `.env` / `.env.example` — set a real `GEMINI_API_KEY` (copy the working
   `GOOGLE_API_KEY` value from `/Users/yotamfromm/dev/tools/gemini-proxy/.env`).
   Remove `GEMINI_PROXY_URL` usage from `process.ts` banner.
5. `bun run check` (tsc) must pass.

## Component 2 — Converter: extracted/ → docs/*.txt (granular input)

`scripts/build-docs.ts` (NEW). Walks the extracted units and writes
`docs/NN-*.txt` in the `[Meta]`/`[Content]` format (paragraphs joined by `---`).

Unit → thinker/work map (hand-coded in the script):

| Unit | thinker | work | granular source |
|------|---------|------|-----------------|
| 02 | ברלין | החתירה אחר האידיאל | primary text (Hebrew) |
| 03 | ברלין | שני מושגים של חירות | primary text (Hebrew) |
| 04 | שקלאר | ליברליזם של פחד | primary text |
| 05 | רולס | על התועלתנות (A Theory of Justice) | primary text |
| 06 | רולס | רעיונות יסוד | glossary only (lecture → eagle) |
| 07 | רולס | מתודה | glossary only (lecture → eagle) |
| 08 | רולס | עקרונות הצדק | glossary only (lecture → eagle) |
| 09 | רולס | המדינה הצודקת | glossary only (lecture → eagle) |
| 10 | הלד | חברה לא-חוזית: מבט פמיניסטי | primary text |
| 11 | נוזיק | אנרכיה, מדינה ואוטופיה | primary text |

Rules:
- Use the **Hebrew** primary text when both He/En exist (course is in Hebrew).
- Concatenate `page-NNN.md` in numeric order; split into paragraphs on blank
  lines; drop page-number-only lines and obvious headers/footers; join with `---`.
- Glossary (`רשימת מונחים`): one term-definition per paragraph.
- Each file's `[Meta]` sets `parent-deck: פילוסופיה פוליטית ב` and each paragraph
  gets a `[[SUBDECK - NN <thinker> — <short work>]]` marker so all cards land in
  a per-unit subdeck (numeric prefix keeps Anki ordering).
- Unit 01 (syllabus/sample-exam/full glossary): glossary → cards; skip
  syllabus/bibliography (not card-worthy). Sample exam → optional later.

## Component 3 — Eagle layer (Claude agents + CandleKeep, run once)

Orchestrated by the main session, **one Sonnet/Claude subagent per unit**. Each:
1. Reads the **whole** primary text (Hebrew) + the **whole** `course-audio`
   lecture transcript for its unit.
2. Optionally queries CandleKeep (the 20 course docs + political-philosophy
   library are already ingested) to verify framing / pull the canonical reading.
3. Produces **synthesis cards** capturing: the text's main thesis, each key
   argument, cross-thinker contrasts (e.g. Berlin↔Mill, Nozick↔Rawls,
   Held↔contractarians), and overall-idea "what you must remember" cards.
   Adaptive count (typically 8–20 per unit).
4. Writes `eagle-cards/NN-unit.json` = `{ meta:{thinker,work,parentDeck,subDeck},
   cards:[{type,front,back,context_logic,tags}] }`. Tag every eagle card with
   `מבט-על` (overview) so they're filterable. `Source_Snippet` for these =
   the work title / "סיכום היחידה".

## Component 4 — Loader for pre-generated cards

`scripts/load-cards.ts` (NEW) — reads `eagle-cards/*.json`, reuses
`flashcardToNote` + `addNote` + `ensureDeck` from `anki-client.ts`, loads each
card to its `parent-deck::subDeck`, caches to `.cache/`, then `syncWithAnkiWeb`.
(Separates generation from loading; the granular path keeps using `process.ts`.)

## Run order & prerequisites

Prerequisites (user/runtime):
- Anki desktop running with the **AnkiConnect** add-on (port 8765).
- The **`Academic Philosophy`** note model present (Front, Back, Context_Logic,
  Source_Snippet, Thinker_Work). `process.ts` aborts if missing.
- `GEMINI_API_KEY` set in `.env`.

Execution:
1. Build Components 1, 2, 4 (Sonnet, repo plumbing). `bun run check` passes.
2. `bun run scripts/build-docs.ts` → populates `docs/`.
3. Eagle agents (Component 3) → `eagle-cards/*.json`.
4. With Anki running: `bun run process` (granular) + `bun run scripts/load-cards.ts` (eagle).
5. Verify deck counts in Anki; AnkiWeb sync.
```
