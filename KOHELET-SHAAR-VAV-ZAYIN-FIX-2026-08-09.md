# Kohelet שער ו / שער ז mislabel — fix report (2026-08-09)

## Background

The design-session audit ("anki-plugin — Course-Agnostic Deck Production Method", 2026-08-06)
found: *"A שער ו/ז mislabel that originated in source segmentation propagated silently into 19
cards."* This report documents the investigation that located those 19 notes precisely, the fix
applied, and one related-but-distinct issue that was deliberately **not** touched.

## Root cause

`docs-kohelet/10-shaar-6.txt` (Unit 10, Anki deck `10 שער ו — הברקה: המסר המזוקק`) has the correct
`work:`/deck title (`שער ו`), but its own body prose mislabels its content as **`שער ז'`** /
`שער ח'` throughout ("שלב ההברקה כולל שני שערים: בשער ז' (ט 13 – יא 6) ... בשער ח'...")
instead of treating the whole ט:13–יב:7 span as the single gate `שער ו'`. This is a segmentation-time
authoring error in the source `.txt` file, not a card-loading bug.

**Ground truth**, corroborated by three independent, mutually-consistent sources:
1. `03b-mavo-3.json` card (front): "השינוי הדרמטי במבנה **שער ו'** (שלב ה\"הברקה\")..." — the
   book-structure overview unit, describing Gate 6 as ONE gate spanning ט:13–יב:7 with four voices.
2. `03-overview.json` / `00-course-overview.json`: "הברקה (ט,13-יב,7): **שער ו'** בלבד - הנחיות
   מעשיות..." — same claim, from two separate overview cards.
3. **The decisive card** — capstone Timeline note **1784735234289** ("טבלת ההתאמה" / the
   course's own gate-correspondence table): *"הברקה (ט 13 - יב 7, ובעקבותיה **שער ז'** עד יב 14):
   **שער ו'** - הנחיות מעשיות..."* — i.e. the Distillation stage (ט:13–יב:7) IS `שער ו'`, and
   `שער ז'` only begins AFTER יב:7, running to יב:14 (the short editors'-epilogue section, which is
   genuinely Unit 11's content: `11 שער ז — חיתום הספר וצירופו לכתבי הקודש`).

So: every card that explicitly names itself `שער ז'` while describing Unit 10 content (the four
collections of ט:13–יא:6, or the יא:1-6 "acting under uncertainty" section) has the letter wrong —
it should say `שער ו'`. Deck 11's own cards, which correctly call themselves `שער ז'`/`שער החתימה`,
were **not** touched.

## Notes fixed (19 total, via `updateNoteFields` — no notes deleted/recreated, review history intact)

| # | noteId | Deck | Field(s) fixed |
|---|--------|------|-----------------|
| 1 | 1784735225762 | 10 שער ו — הברקה (granular) | Context_Logic |
| 2 | 1784735225815 | 10 שער ו — הברקה (granular) | Back, Context_Logic |
| 3 | 1784735225838 | 10 שער ו — הברקה (granular) | Front |
| 4 | 1784735225861 | 10 שער ו — הברקה (granular) | Front |
| 5 | 1784735225887 | 10 שער ו — הברקה (granular) | Front |
| 6 | 1784735225912 | 10 שער ו — הברקה (granular) | Front |
| 7 | 1784735226939 | 10 שער ו — הברקה (granular) | Front |
| 8 | 1784735226965 | 10 שער ו — הברקה (granular) | Front, Back |
| 9 | 1784735227014 | 10 שער ו — הברקה (granular) | Front |
| 10 | 1784735227210 | 10 שער ו — הברקה (granular) | Context_Logic |
| 11 | 1784735231639 | 10 שער ו — הברקה::Overview | Context_Logic |
| 12 | 1784735231690 | 10 שער ו — הברקה::Overview | Front |
| 13 | 1784735231737 | 10 שער ו — הברקה::Overview | Front |
| 14 | 1784735231789 | 10 שער ו — הברקה::Overview | Front |
| 15 | 1784735231813 | 10 שער ו — הברקה::Overview | Front |
| 16 | 1784735231866 | 10 שער ו — הברקה::Overview | Front |
| 17 | 1784735231889 | 10 שער ו — הברקה::Overview | Front |
| 18 | 1784735232939 | 00 סקירת הקורס::דמויות (capstone, Fox card) | Back |
| 19 | 1785048593294 | 12 תרגול לקראת המבחן (exam-MC) | Question |

Every fix is a single-character swap (ז→ו) inside the `שער X'` token, applied with a regex
(`שער ז['׳]` → `שער ו` + same quote mark) — nothing else in any field was rewritten. Diffed and
reviewed before applying; read back and re-verified (zero remaining `שער ז'` matches) after.

**Tags left untouched, flagged for optional follow-up:** three of the fixed notes also carry a tag
that encodes the same wrong letter — `שער_ז` (1784735225815), `מבנה_שער_ז` (1784735225838),
`מיפוי_שער_ז` (1784735231866). The task scope was field content via `updateNoteFields`; tags are a
separate AnkiConnect call (`replaceTags`) and were deliberately left alone rather than silently
expanding scope. Recommended follow-up (not run): rename these three tags to `שער_ו` /
`מבנה_שער_ו` / `מיפוי_שער_ו`.

## Flagged, NOT fixed — needs a human content decision

**noteId 1784735234016** (capstone Timeline, deck `00 סקירת הקורס::ציר זמן`, tag `שער_ז`):

- Front: `"שער ז' (יא 7 - יב 14), שער החתימה: מהם שלושת חלקיו..."`
- Back: three parts — חלק א' (יא 7-10), חלק ב' (יב 1-7), חלק ג' (יב 8-14) — all framed as `שער ז'`.

Per the decoder card (1784735234289), only חלק ג' (יב 8-14) is actually `שער ז'` territory; חלקים
א'+ב' (יא 7 – יב 7) belong to `שער ו'`/the Distillation stage. This is **not a one-letter label
swap** — the card's entire content (front question, all three back segments) is built around the
wrong three-way partition. Fixing it correctly would mean restructuring or splitting the card, not
just relabeling it, so per instructions this was left untouched and is reported here instead of
being silently rewritten. Recommend: human review of whether to split this card (Essential's-worth
of חלק ג' content moved to a properly-scoped שער ז' card; חלקים א'/ב' either merged into an
existing שער ו' timeline entry or dropped as redundant with it).

## Verification

Read-back after applying: all 19 notes confirmed to no longer contain `שער ז'` anywhere in their
fields (`b3-verify.py`, run 2026-08-09 — all `OK`).
