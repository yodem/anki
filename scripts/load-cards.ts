#!/usr/bin/env bun
/**
 * Load pre-generated flashcards from the eagle-cards/ directory into Anki.
 *
 * Each *.json file in eagle-cards/ must have the shape:
 *   {
 *     meta: { thinker, work, chapter?, parentDeck, subDeck },
 *     cards: [{ type, front, back, context_logic, tags }]
 *   }
 *
 * Usage: bun run scripts/load-cards.ts
 */

import { readdir, readFile, mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import {
  checkAnkiConnection,
  checkModel,
  ensureDeck,
  flashcardToNote,
  addNote,
  syncWithAnkiWeb,
  type GeneratedFlashcard
} from '../src/anki-client';
import type { DocumentMeta } from '../src/txt-processor';
import { logger } from '../src/logger';

// ============== TYPES ==============

interface EagleCardMeta {
  thinker: string;
  work: string;
  chapter?: string;
  parentDeck: string;
  subDeck: string;
}

interface EagleCard {
  type: string;
  front: string;
  back: string;
  context_logic: string;
  tags: string[];
}

interface EagleCardFile {
  meta: EagleCardMeta;
  cards: EagleCard[];
}

// ============== CONFIG ==============

const EAGLE_CARDS_DIR = join(import.meta.dir, '..', 'eagle-cards');
const CACHE_DIR = join(import.meta.dir, '..', '.cache');
const EAGLE_TAG = 'מבט-על';

// ============== HELPERS ==============

function coerceType(raw: string): GeneratedFlashcard['type'] {
  const valid = ['Concept', 'Argument', 'Context', 'Contrast'] as const;
  if ((valid as readonly string[]).includes(raw)) return raw as GeneratedFlashcard['type'];
  return 'Concept';
}

// ============== MAIN ==============

async function main() {
  logger.banner();
  logger.info('📂 Eagle Cards directory: ' + EAGLE_CARDS_DIR);

  // Check Anki connection
  logger.divider('Checking Anki');
  const ankiOk = await checkAnkiConnection();
  if (!ankiOk) {
    process.exit(1);
  }

  const modelOk = await checkModel();
  if (!modelOk) {
    process.exit(1);
  }

  // Read eagle-cards directory
  let files: string[];
  try {
    const entries = await readdir(EAGLE_CARDS_DIR);
    files = entries.filter(f => f.endsWith('.json')).map(f => join(EAGLE_CARDS_DIR, f));
  } catch {
    logger.warn('eagle-cards/ directory does not exist or is unreadable — nothing to load.');
    process.exit(0);
  }

  if (files.length === 0) {
    logger.info('No *.json files found in eagle-cards/ — nothing to load.');
    process.exit(0);
  }

  logger.info(`Found ${files.length} eagle-card file(s)`);

  // Ensure cache directory
  await mkdir(CACHE_DIR, { recursive: true });

  let totalAdded = 0;
  const errors: string[] = [];

  logger.divider('Loading Cards');

  for (const filePath of files) {
    const filename = filePath.split('/').pop()!;
    logger.info(`Processing: ${filename}`);

    let data: EagleCardFile;
    try {
      const raw = await readFile(filePath, 'utf-8');
      data = JSON.parse(raw) as EagleCardFile;
    } catch (err) {
      errors.push(`${filename}: failed to read/parse — ${err}`);
      logger.error(`  Failed to read/parse ${filename}: ${err}`);
      continue;
    }

    const { meta, cards } = data;

    if (!meta?.parentDeck || !meta?.subDeck) {
      errors.push(`${filename}: missing meta.parentDeck or meta.subDeck`);
      logger.error(`  ${filename} is missing meta.parentDeck or meta.subDeck — skipping`);
      continue;
    }

    const fullDeckName = `${meta.parentDeck}::${meta.subDeck}`;

    // Ensure deck exists
    try {
      await ensureDeck(fullDeckName);
    } catch (err) {
      errors.push(`${filename}: ensureDeck failed — ${err}`);
      logger.error(`  ensureDeck failed: ${err}`);
      continue;
    }

    // Build DocumentMeta compatible with flashcardToNote
    const docMeta: DocumentMeta = {
      thinker: meta.thinker,
      work: meta.work,
      chapter: meta.chapter || '',
      parentDeck: meta.parentDeck
    };

    const sourceParagraph = `${meta.work}${meta.chapter ? ` / ${meta.chapter}` : ''} (סיכום יחידה)`;

    const generatedCards: GeneratedFlashcard[] = cards.map(c => ({
      type: coerceType(c.type),
      front: c.front,
      back: c.back,
      context_logic: c.context_logic || '',
      tags: [
        ...new Set([
          ...(c.tags || []),
          EAGLE_TAG
        ])
      ].map(t => t.replace(/\s+/g, '_'))
    }));

    // Cache this file's cards
    const cacheFilename = `eagle_${filename.replace(/[^a-zA-Z0-9א-ת]/g, '_')}_${Date.now()}.json`;
    const cachePath = join(CACHE_DIR, cacheFilename);
    await writeFile(cachePath, JSON.stringify({
      source: filePath,
      meta,
      cards: generatedCards,
      timestamp: new Date().toISOString()
    }, null, 2));
    logger.debug(`  Cached to ${cacheFilename}`);

    // Add each card to Anki
    for (const card of generatedCards) {
      const note = flashcardToNote(card, docMeta, meta.parentDeck, sourceParagraph, meta.subDeck);
      const result = await addNote(note);

      if (result.success) {
        if (result.error !== 'duplicate') {
          totalAdded++;
        }
      } else {
        errors.push(`${filename} — "${card.front.substring(0, 40)}…": ${result.error}`);
        logger.warn(`  Failed to add card: ${result.error}`);
      }
    }

    logger.info(`  → ${generatedCards.length} cards processed for ${fullDeckName}`);
  }

  // Sync
  logger.divider('Syncing');
  await syncWithAnkiWeb();

  // Summary
  logger.divider('Done!');
  logger.success(`
📊 Summary:
   Files processed: ${files.length}
   Cards added: ${totalAdded}
   Errors: ${errors.length}
  `);

  if (errors.length > 0) {
    logger.warn('Errors:');
    errors.forEach(e => console.log(`  - ${e}`));
  }
}

main().catch(console.error);
