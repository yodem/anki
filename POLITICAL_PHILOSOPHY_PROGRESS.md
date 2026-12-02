# Overnight Build Progress — פילוסופיה פוליטית ב → Anki

Goal: Hebrew Anki deck `פילוסופיה פוליטית ב` with one subdeck per unit (01–11),
high quality for exam prep. Granular (Gemini in-repo) + Eagle (Claude+grounding) cards.

## Prereqs (all ✓ as of start)
- bun 1.2.21 ✓ · AnkiConnect 8765 ✓ · model `Academic Philosophy` ✓
- Gemini key works ✓ · NotebookLM c2cddaef ✓ · ck/nlm ✓ · 11 units ✓

## Status
- [x] A. Decouple proxy: src/prompts.ts + Gemini SDK in src/gemini-client.ts + scripts/load-cards.ts + .env key + bun install + check + smoke (3 cards) ✓
- [x] B. Converter scripts/build-docs.ts → 11 docs/*.txt, 341 paragraphs ✓
- [~] C. Granular run: `bun run process` IN PROGRESS (background PID 65956, ~17/341 at 20:27, 0 errors) → log logs/granular-run.log
- [x] D. Eagle layer: 11 agents → eagle-cards/*.json, 161 cards total, all valid ✓
- [x] E. Load eagle: 161 cards into Anki (tag מבט-על), synced ✓
- [x] C. Granular run COMPLETE: 341/341 paragraphs, 1571 cards, 1 transient error → retried OK (+3) ✓
- [x] F. Verified per-subdeck counts, quality spot-check, AnkiWeb synced ✓

## FINAL RESULT (complete)
Deck `פילוסופיה פוליטית ב` — **1,743 cards** across 11 subdecks, all Hebrew. Synced to AnkiWeb.
Each card = note model `Academic Philosophy` (Front/Back/Context_Logic/Source_Snippet/Thinker_Work).
Two layers per unit: granular (adaptive per-paragraph) + eagle synthesis (tag `מבט-על`, 161 total).

| Subdeck | cards |
|---|---|
| 01 מבוא — מונחי יסוד | 71 |
| 02 ברלין — החתירה אחר האידיאל | 207 |
| 03 ברלין — שני מושגים של חירות | 497 |
| 04 שקלאר — ליברליזם של פחד | 273 |
| 05 רולס — ביקורת על התועלתנות | 89 |
| 06 רולס — רעיונות יסוד | 27 |
| 07 רולס — מתודה | 23 |
| 08 רולס — עקרונות הצדק | 23 |
| 09 רולס — המדינה הצודקת | 17 |
| 10 הלד — ביקורת פמיניסטית | 279 |
| 11 נוזיק — ביקורת ליברטריאנית | 237 |

Note: units 06-09 are lecture-only (no primary reading text existed), so they're smaller —
their content is carried by the eagle synthesis cards mined from the lecture transcripts.

## Repo changes (gemini-proxy fully removed from the path)
- src/gemini-client.ts → calls Gemini SDK directly (was: proxy fetch)
- src/prompts.ts (NEW) → ported Hebrew prompt, adaptive density
- scripts/build-docs.ts (NEW) → extracted/ → docs/*.txt
- scripts/load-cards.ts (NEW) → loads eagle-cards/*.json into Anki
- .env → real GEMINI_API_KEY · package.json → @google/generative-ai
- docs-archive/שופטים.txt → stray prior-project file moved out (preserved)
- To regenerate anytime: `bun run process` (granular) + `bun run scripts/load-cards.ts` (eagle)

## Deck plan
Parent: `פילוסופיה פוליטית ב`
Subdecks: `01 מבוא — מונחי יסוד`, `02 ברלין — החתירה אחר האידיאל`,
`03 ברלין — שני מושגים של חירות`, `04 שקלאר — ליברליזם של פחד`,
`05 רולס — ביקורת על התועלתנות`, `06 רולס — רעיונות יסוד`, `07 רולס — מתודה`,
`08 רולס — עקרונות הצדק`, `09 רולס — המדינה הצודקת`,
`10 הלד — ביקורת פמיניסטית`, `11 נוזיק — ביקורת ליברטריאנית`

## Rawls expansion (2026-06-25)
Triggered by: Rawls under-covered (units 06-09 had only eagle/lecture cards — no primary
text existed at original build time). Added A Theory of Justice + Justice as Fairness
(Restatement) → CandleKeep (full books, ToC) + reading sections into extracted/06-09.
- 87 reading-based cards (tag מקור-קריאה) → subdecks 05-09.
- Granular paragraph pass on the new Restatement readings (docs-rawls/, DOCS_DIR override):
  84 paragraphs (mostly deep) → ~+90 cards/unit into 06-09. Log: logs/rawls-granular.log.
- NEW capstone subdeck "רולס — המהלך הטיעוני הכולל" (26 connected-arc cards, tag מהלך-כולל).
Every Rawls unit now has BOTH granular + eagle layers, plus the cross-unit flow deck.
