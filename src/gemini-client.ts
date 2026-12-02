/**
 * Gemini SDK Client
 * Generates flashcards directly via @google/generative-ai (no proxy required).
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { logger } from './logger';
import type { DocumentMeta } from './txt-processor';
import type { GeneratedFlashcard } from './anki-client';
import { buildSystemInstruction, buildUserMessage } from './prompts';
import { buildBibleSystemInstruction, buildBibleUserMessage } from './prompts-bible';

const PHILOSOPHY_TYPES = ['Concept', 'Argument', 'Context', 'Contrast'] as const;
const BIBLE_TYPES = ['Concept', 'Argument', 'Context', 'Contrast', 'Verse', 'Verse-Text Relation'] as const;
type ValidType = typeof BIBLE_TYPES[number];

function coerceType(raw: string, isBible: boolean): ValidType {
  const validTypes: readonly string[] = isBible ? BIBLE_TYPES : PHILOSOPHY_TYPES;
  if (validTypes.includes(raw)) return raw as ValidType;
  return 'Concept';
}

/**
 * Sleep for `ms` milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Generate flashcards from a paragraph using the Gemini SDK directly.
 *
 * @param paragraph     - The paragraph text to analyse.
 * @param meta          - Document metadata (thinker, work, chapter, …).
 * @param proxyUrl      - Ignored (kept for API compatibility with process.ts).
 * @param extraCards    - When true, ask the model for deep / comprehensive coverage.
 */
export async function generateFlashcards(
  paragraph: string,
  meta: DocumentMeta,
  proxyUrl?: string,   // unused — kept so process.ts needs no edits
  extraCards: boolean = false
): Promise<GeneratedFlashcard[]> {
  const modelName = process.env.GEMINI_MODEL || 'gemini-2.5-pro';
  logger.debug(`Generating flashcards with Gemini SDK (model: ${modelName})`);

  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
  const model = genAI.getGenerativeModel({ model: modelName });

  const isBible = meta.domain === 'bible';

  const systemInstruction = isBible ? buildBibleSystemInstruction() : buildSystemInstruction();
  const userMessage = isBible
    ? buildBibleUserMessage(
        paragraph,
        { thinker: meta.thinker, work: meta.work, chapter: meta.chapter || undefined },
        extraCards
      )
    : buildUserMessage(
        paragraph,
        { thinker: meta.thinker, work: meta.work, chapter: meta.chapter || undefined },
        extraCards
      );

  // Combine system instruction + user message into a single user turn
  // (matches how the proxy's "isFirstMessage" path worked)
  const prompt = systemInstruction + '\n\n' + userMessage;

  const MAX_RETRIES = 3;
  const BACKOFF_BASE_MS = 2000;

  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const result = await model.generateContent({
        contents: [{ role: 'user', parts: [{ text: prompt }] }]
      });

      const rawText = result.response.text().trim();
      logger.debug(`Gemini raw response length: ${rawText.length}`);

      // ── Parse ──────────────────────────────────────────────────────────────
      // Strip ```json / ``` fences and any leading/trailing prose
      let jsonText = rawText;

      // Remove opening ```json or ``` fence
      jsonText = jsonText.replace(/^```(?:json)?\s*/i, '');
      // Remove closing ``` fence
      jsonText = jsonText.replace(/\s*```\s*$/, '');
      // Find the first { to skip any leading prose
      const braceIdx = jsonText.indexOf('{');
      if (braceIdx > 0) {
        jsonText = jsonText.slice(braceIdx);
      }
      // Trim trailing prose after the last }
      const lastBrace = jsonText.lastIndexOf('}');
      if (lastBrace !== -1 && lastBrace < jsonText.length - 1) {
        jsonText = jsonText.slice(0, lastBrace + 1);
      }

      const parsed = JSON.parse(jsonText) as { flashcards?: unknown[] };

      if (!parsed.flashcards || !Array.isArray(parsed.flashcards)) {
        logger.warn('Gemini response missing flashcards array — returning empty');
        return [];
      }

      // ── Validate & coerce each card ─────────────────────────────────────────
      let flashcards: GeneratedFlashcard[] = parsed.flashcards
        .filter((card: unknown): card is Record<string, unknown> => {
          if (!card || typeof card !== 'object') return false;
          const c = card as Record<string, unknown>;
          return (
            typeof c.type === 'string' &&
            typeof c.front === 'string' &&
            typeof c.back === 'string'
          );
        })
        .map((card: Record<string, unknown>): GeneratedFlashcard => ({
          type: coerceType(card.type as string, isBible),
          front: (card.front as string).trim(),
          back: (card.back as string).trim(),
          context_logic: typeof card.context_logic === 'string'
            ? card.context_logic.trim()
            : '',
          source: typeof card.source === 'string' ? card.source.trim() : '',
          tags: Array.isArray(card.tags)
            ? (card.tags as unknown[]).filter((t): t is string => typeof t === 'string')
            : []
        }));

      // ── Meta-tagging ──────────────────────────────────────────────────────
      // Bible domain: no lecturer (meta.thinker) tag — only work, chapter, type, model tags.
      // Philosophy path: unchanged, keeps thinker as a tag.
      flashcards = flashcards.map(card => ({
        ...card,
        tags: [
          ...new Set([
            card.type,
            ...(isBible ? [] : [meta.thinker]),
            meta.work,
            ...(meta.chapter ? [meta.chapter] : []),
            ...(card.tags || [])
          ])
        ].map(tag => tag.replace(/\s+/g, '_'))
      }));

      return flashcards;

    } catch (err) {
      lastError = err;

      // Check if it's a transient error (429 / 5xx / network)
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient =
        /429|500|502|503|504|ECONNRESET|ENOTFOUND|network/i.test(msg);

      if (isTransient && attempt < MAX_RETRIES) {
        const delay = BACKOFF_BASE_MS * Math.pow(2, attempt - 1);
        logger.warn(`Gemini transient error (attempt ${attempt}/${MAX_RETRIES}), retrying in ${delay}ms: ${msg}`);
        await sleep(delay);
        continue;
      }

      // Non-transient or final attempt — re-throw
      break;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Gemini SDK error: ${String(lastError)}`);
}
