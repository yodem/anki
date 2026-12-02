/**
 * AnkiConnect Client
 * Adds cards to Anki via AnkiConnect API
 */

import { logger } from './logger';
import type { DocumentMeta } from './txt-processor';

const ANKI_CONNECT_URL = process.env.ANKI_CONNECT_URL || 'http://127.0.0.1:8765';
const MODEL_NAME = process.env.ANKI_MODEL_NAME || 'Academic Philosophy';

// ============== TYPES ==============

export interface GeneratedFlashcard {
  type: 'Concept' | 'Argument' | 'Context' | 'Contrast' | 'Verse' | 'Verse-Text Relation';
  front: string;
  back: string;
  context_logic: string;
  source?: string;
  tags: string[];
}

export interface AnkiNote {
  deckName: string;
  modelName: string;
  fields: {
    Front: string;
    Back: string;
    Context_Logic: string;
    Source_Snippet: string;
    Thinker_Work?: string;
    Source_Ref?: string;
  };
  tags: string[];
}

export interface AddNoteResult {
  success: boolean;
  noteId?: number;
  error?: string;
}

// ============== ANKI CONNECT ==============

async function invokeAnkiConnect<T>(action: string, params?: Record<string, unknown>): Promise<T> {
  const response = await fetch(ANKI_CONNECT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, version: 6, params })
  });
  
  if (!response.ok) {
    throw new Error(`AnkiConnect HTTP error: ${response.status}`);
  }
  
  const data = await response.json() as { error?: string; result?: T };
  if (data.error) {
    throw new Error(`AnkiConnect error: ${data.error}`);
  }
  
  return data.result as T;
}

/**
 * Check if Anki is running and AnkiConnect is available
 */
export async function checkAnkiConnection(): Promise<boolean> {
  try {
    const version = await invokeAnkiConnect<number>('version');
    logger.success(`Connected to AnkiConnect v${version}`);
    return true;
  } catch {
    logger.error('Failed to connect to AnkiConnect. Make sure Anki is running.');
    return false;
  }
}

/**
 * Get all deck names
 */
export async function getAllDecks(): Promise<string[]> {
  return await invokeAnkiConnect<string[]>('deckNames');
}

/**
 * Check if a deck exists
 */
export async function deckExists(deckName: string): Promise<boolean> {
  const decks = await getAllDecks();
  return decks.includes(deckName);
}

/**
 * Ensure the deck exists, create if not
 * Also ensures parent deck exists for subdecks
 */
export async function ensureDeck(deckName: string): Promise<void> {
  // If this is a subdeck (contains ::), ensure parent exists first
  const parts = deckName.split('::');
  if (parts.length > 1) {
    // Create parent deck first
    const parentDeck = parts[0]!;
    await invokeAnkiConnect('createDeck', { deck: parentDeck });
    logger.debug(`Parent deck "${parentDeck}" is ready`);
  }
  
  // Create the full deck (including subdeck)
  await invokeAnkiConnect('createDeck', { deck: deckName });
  logger.info(`Deck "${deckName}" is ready`);
}

/**
 * Get subdeck name from document meta
 */
export function getSubdeckName(meta: DocumentMeta, parentDeck: string): string {
  const subdeckParts = [meta.thinker, meta.work];
  if (meta.chapter) {
    subdeckParts.push(meta.chapter);
  }
  const subdeckName = subdeckParts.join('-');
  return `${parentDeck}::${subdeckName}`;
}

/**
 * Check if the model exists
 */
export async function checkModel(): Promise<boolean> {
  const models = await invokeAnkiConnect<string[]>('modelNames');
  const exists = models.includes(MODEL_NAME);
  
  if (exists) {
    logger.success(`Model "${MODEL_NAME}" found`);
  } else {
    logger.error(`Model "${MODEL_NAME}" not found. Please create it in Anki first.`);
  }
  
  return exists;
}

/**
 * Convert a generated flashcard to Anki note format
 */
export function flashcardToNote(
  flashcard: GeneratedFlashcard,
  meta: DocumentMeta,
  parentDeck: string,
  sourceParagraph: string,
  customSubDeck?: string
): AnkiNote {
  // Format source with quotation marks and metadata in parentheses
  const sourceMetadata = meta.chapter
    ? `(${meta.thinker}, ${meta.work}, ${meta.chapter})`
    : `(${meta.thinker}, ${meta.work})`;
  const formattedSource = `"${sourceParagraph}" ${sourceMetadata}`;

  // Create subdeck name:
  // When parent-deck is specified in meta, customSubDeck is REQUIRED
  // When parent-deck is not specified, fall back to thinker-work naming
  let fullDeckName: string;
  if (meta.parentDeck) {
    if (!customSubDeck) {
      throw new Error(`customSubDeck is required when parent-deck is specified in meta`);
    }
    fullDeckName = `${parentDeck}::${customSubDeck}`;
  } else {
    // Legacy mode: use thinker-work or custom subdeck
    fullDeckName = customSubDeck
      ? `${parentDeck}::${customSubDeck}`
      : getSubdeckName(meta, parentDeck);
  }

  // The 5th field differs by note type: philosophy notes carry a
  // Thinker_Work label; Bible notes carry a precise Source_Ref citation
  // (unit/section label + the per-card primary-source references).
  const isBibleModel = MODEL_NAME === 'Academic Bible' || meta.domain === 'bible';

  const fields: AnkiNote['fields'] = {
    Front: flashcard.front,
    Back: flashcard.back,
    Context_Logic: flashcard.context_logic,
    Source_Snippet: formattedSource
  };

  if (isBibleModel) {
    const unitLabel = `${meta.work}${meta.chapter ? ` §${meta.chapter}` : ''}`;
    fields.Source_Ref = `${unitLabel}${flashcard.source ? ` · ${flashcard.source}` : ''}`;
  } else {
    fields.Thinker_Work = `${meta.thinker} - ${meta.work}${meta.chapter ? ` (${meta.chapter})` : ''}`;
  }

  return {
    deckName: fullDeckName,
    modelName: MODEL_NAME,
    fields,
    tags: flashcard.tags
  };
}

/**
 * Add a single note to Anki
 */
export async function addNote(note: AnkiNote): Promise<AddNoteResult> {
  try {
    const noteId = await invokeAnkiConnect<number>('addNote', {
      note: { ...note, options: { allowDuplicate: false, duplicateScope: 'deck' } }
    });
    return { success: true, noteId };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    if (errorMsg.includes('duplicate')) {
      logger.debug(`Skipped duplicate: ${note.fields.Front.substring(0, 50)}...`);
      return { success: true, error: 'duplicate' };
    }
    return { success: false, error: errorMsg };
  }
}

/**
 * Sync with AnkiWeb
 */
export async function syncWithAnkiWeb(): Promise<void> {
  try {
    await invokeAnkiConnect('sync');
    logger.success('Synced with AnkiWeb');
  } catch (error) {
    logger.warn(`Sync failed: ${error}`);
  }
}
