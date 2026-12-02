#!/usr/bin/env bun
/**
 * build-docs.ts — Political Philosophy Anki Converter
 * Reads extracted markdown → writes pipeline .txt files to docs/
 */

import { readFileSync, readdirSync, mkdirSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';

const EXTRACTED_ROOT = '/Users/yotamfromm/dev/jewish-studies/bar-ilan/political-philosophy/extracted';
const DOCS_OUT = '/Users/yotamfromm/dev/learning/anki/docs';
const PARENT_DECK = 'פילוסופיה פוליטית ב';

interface UnitDef {
  folderGlob: string;
  slug: string;
  thinker: string;
  work: string;
  subdeck: string;
  primaryTextHebrew?: string;
  primaryTextFallback?: string;
  glossaryFile?: string;
  glossaryOnly?: boolean;
}

const UNITS: UnitDef[] = [
  { folderGlob: '01-מבוא', slug: '01-mavo', thinker: '—', work: 'מבוא', subdeck: '01 מבוא — מונחי יסוד', glossaryFile: 'רשימת מונחים כוללת.md', glossaryOnly: true },
  { folderGlob: '02-המאה העשרים', slug: '02-berlin-ideal', thinker: 'ברלין', work: 'החתירה אחר האידיאל', subdeck: '02 ברלין — החתירה אחר האידיאל', primaryTextHebrew: 'ברלין, החתירה אחר האידיאל.md', glossaryFile: 'רשימת מונחים.md' },
  { folderGlob: '03-ליברליזם חירות', slug: '03-berlin-liberty', thinker: 'ברלין', work: 'שני מושגים של חירות', subdeck: '03 ברלין — שני מושגים של חירות', primaryTextHebrew: 'ברלין, 2 מושגים של חירות.md', glossaryFile: 'רשימת מונחים.md' },
  { folderGlob: '04-ליברליזם של פחד', slug: '04-shklar-fear', thinker: 'שקלאר', work: 'ליברליזם של פחד', subdeck: '04 שקלאר — ליברליזם של פחד', primaryTextFallback: 'שקלאר, ליברליזם של פחד.md', glossaryFile: 'רשימת מונחים.md' },
  { folderGlob: '05-הביקורת של רולס', slug: '05-rawls-utility', thinker: 'רולס', work: 'ביקורת על התועלתנות', subdeck: '05 רולס — ביקורת על התועלתנות', primaryTextFallback: 'רולס על התועלתנות (מתוך A Theory of Justice).md', glossaryFile: 'רשימת מונחים.md' },
  { folderGlob: '06-רולס רעיונות יסוד', slug: '06-rawls-ideas', thinker: 'רולס', work: 'רעיונות יסוד', subdeck: '06 רולס — רעיונות יסוד', glossaryFile: 'רשימת מונחים.md', glossaryOnly: true },
  { folderGlob: '07-רולס מתודה', slug: '07-rawls-method', thinker: 'רולס', work: 'מתודה', subdeck: '07 רולס — מתודה', glossaryFile: 'רשימת מונחים.md', glossaryOnly: true },
  { folderGlob: '08-רולס עקרונות הצדק', slug: '08-rawls-principles', thinker: 'רולס', work: 'עקרונות הצדק', subdeck: '08 רולס — עקרונות הצדק', glossaryFile: 'רשימת מונחים.md', glossaryOnly: true },
  { folderGlob: '09-רולס המדינה', slug: '09-rawls-state', thinker: 'רולס', work: 'המדינה הצודקת', subdeck: '09 רולס — המדינה הצודקת', glossaryFile: 'רשימת מונחים.md', glossaryOnly: true },
  { folderGlob: '10-ביקורת פמיניסטית', slug: '10-held-feminist', thinker: 'הלד', work: 'חברה לא-חוזית: מבט פמיניסטי', subdeck: '10 הלד — ביקורת פמיניסטית', primaryTextFallback: 'Held, Non-Contractual Society A Feminist View.md' },
  { folderGlob: '11-ביקורת ליברטריאנית', slug: '11-nozick-libertarian', thinker: 'נוזיק', work: 'אנרכיה, מדינה ואוטופיה', subdeck: '11 נוזיק — ביקורת ליברטריאנית', primaryTextFallback: 'Robert Nozick, Anarchy, State and Utopia.md' },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

function findFolder(glob: string): string | null {
  const entries = readdirSync(EXTRACTED_ROOT, { withFileTypes: true });
  for (const e of entries) {
    if (e.isDirectory() && e.name.startsWith(glob)) return join(EXTRACTED_ROOT, e.name);
  }
  return null;
}

const PAGE_NUM_RE = /^\[?\s*\d+\s*\]?\.?$/;
const FOOTNOTE_ONLY_RE = /^[¹²³⁴⁵⁶⁷⁸⁹⁰]+\.?\s*$/;

const RUNNING_HEADERS = [
  /^האנושות\s*[—–-]\s*בול עץ עיקש$/,
  /^החתירה אחר האידיאל$/,
  /^התחירה אחר האידיאל$/,
  /^החדירה אחר האידיאל$/,
  /^שני מושגים של חירות$/,
  /^ארבע מסות על חירות$/,
  /^\d+\s*(שני מושגים של חירות|ארבע מסות על חירות)$/,
  /^(שני מושגים של חירות|ארבע מסות על חירות)\s+\d+$/,
  /^ליברליזם של פחד\s*[•·]?\s*\d+$/,
  /^The Liberalism of Fear\s*[•·]\s*\d+$/,
  /^Varieties of Liberalism Today\s*[·•]\s*\d+$/,
  /^Justice as Fairness$/,
  /^Beyond the Minimal State\?$/,
  /^Distributive Justice\s*\d*$/,
  /^Virginia Held$/,
  /^https?:\/\//,
];

const SKIP_PARA_PATTERNS = [
  /^A THEORY OF JUSTICE\s*$/,
  /^JOHN RAWLS\s*$/,
  /^THE BELKNAP PRESS/,
  /^HARVARD UNIVERSITY PRESS/,
  /^CANADIAN JOURNAL OF PHILOSOPHY/,
  /^EDITED BY\s*$/,
  /^NANCY L\. ROSENBLUM\s*$/,
  /^Cambridge, Massachusetts/,
  /^London, England/,
  /^ספריית אפקים/,
  /^הוצאת עם עובד/,
  /^אוניברסיטת בר/,
  /^ספריית המחלקה/,
  /^לפילוסופיה/,
  /^הספריות/,
  /^\[illegible\]$/i,
  /^City University of New York/,
  /^New York, NY/,
  /^This paper was first presented/,
  /^\*\s*This paper/,
  /תוכן\s*עניינים/,
  // Bibliography continuation fragments (starts mid-sentence with a book title / date)
  /^Sentiments \(\d{4}\)/,
  /^Finally, we should note here the essays/,
  // Footnote text blocks (start with footnote text like "On this point see also")
  /^On this point see also/,
  /^Here I adopt/,
];

function isSkippableLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  if (PAGE_NUM_RE.test(t)) return true;
  if (FOOTNOTE_ONLY_RE.test(t)) return true;
  for (const p of RUNNING_HEADERS) if (p.test(t)) return true;
  return false;
}

function isSkippableParagraph(text: string): boolean {
  const t = text.trim();
  if (!t || t.length < 30) return true;
  for (const p of SKIP_PARA_PATTERNS) if (p.test(t)) return true;
  const lines = t.split('\n');
  // Paragraph that starts with a numbered footnote (e.g. "1. הרצאה זו..." or "8. Henri Poincaré...")
  if (/^\d+[\.\s]/.test(lines[0]!.trim())) return true;
  // Mostly footnote / bibliography lines (numbered or citation-style)
  const fnLines = lines.filter(l => {
    const lt = l.trim();
    return /^\d+[\.\s]/.test(lt) ||
      (/\([\w\s]+\s+\d{4}\)/.test(lt)) ||
      /^\d+\s+(I shall|See|For|On |The |He |This|We |To |As )/.test(lt);
  });
  if (lines.length >= 2 && fnLines.length / lines.length > 0.55) return true;
  return false;
}

function cleanMarkdown(raw: string): string {
  const lines = raw.split('\n');
  const out: string[] = [];
  let firstHeadingDone = false;
  for (const line of lines) {
    if (/^##\s*Page\s+\d+/i.test(line.trim())) continue;
    if (/^#\s+/.test(line) && !firstHeadingDone) { firstHeadingDone = true; continue; }
    if (line.trim() === '---') continue;
    if (isSkippableLine(line)) continue;
    const l = line
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/&nbsp;/g, ' ')
      .replace(/<[^>]+>/g, '');
    out.push(l);
  }
  return out.join('\n');
}

function splitIntoParagraphs(text: string): string[] {
  const collapsed = text.replace(/\n{3,}/g, '\n\n');
  const rawParas = collapsed.split(/\n\n+/);
  const merged: string[] = [];
  let buffer = '';
  for (const raw of rawParas) {
    const p = raw.trim();
    if (!p || isSkippableParagraph(p)) continue;
    if (buffer) {
      if (buffer.length < 250) buffer = buffer + '\n' + p;
      else { merged.push(buffer); buffer = p; }
    } else {
      buffer = p;
    }
  }
  if (buffer && !isSkippableParagraph(buffer)) merged.push(buffer);
  // Second pass: absorb trailing tiny fragments
  const result: string[] = [];
  for (const p of merged) {
    if (p.length < 120 && result.length > 0) result[result.length - 1] += '\n' + p;
    else result.push(p);
  }
  return result.filter(p => p.trim().length > 30);
}

const EXTRA_KW = ['טיעון', 'לכן', 'כלומר', 'ולכן', 'משמע', 'מכאן', 'נובע', 'הגדרה', 'מוגדר', 'פירוש', 'עיקרון', 'מסקנה', 'בהכרח', 'אפריורי', 'therefore', 'thus', 'hence', 'argument', 'principle', 'conclusion', 'entails', 'implies', 'definition'];

function isExtraCards(text: string): boolean {
  const lower = text.toLowerCase();
  let hits = 0;
  for (const kw of EXTRA_KW) if (lower.includes(kw)) hits++;
  if (hits >= 2) return true;
  if (text.length > 800 && hits >= 1) return true;
  if (text.length > 1200) return true;
  return false;
}

function parseGlossary(mdPath: string): string[] {
  const raw = readFileSync(mdPath, 'utf-8');
  const lines = raw.split('\n');
  const paragraphs: string[] = [];
  let current: string[] = [];

  const flush = () => {
    const t = current.join('\n').trim();
    if (t.length > 10) paragraphs.push(t);
    current = [];
  };

  for (const line of lines) {
    const t = line.trim();
    if (/^#{1,3}\s*(Page|עמוד)\s*\d+/i.test(t)) continue;
    if (/^#\s+/.test(t)) continue;
    if (t === '---') continue;
    if (!t) continue;
    // Section headers like "ברלין", "שקלאר" etc.
    if (/^(ברלין|שקלאר|רולס|הלד|נוזיק|דמוקרטיה)$/.test(t)) {
      flush();
      current.push(t + ':');
      continue;
    }
    // Strip bullet markers
    const termLine = t.replace(/^[•*\-]\s*/, '').replace(/\s*[•]\s*$/, '').trim();
    if (termLine) current.push(termLine);
  }
  flush();

  // If only one big block, chunk into groups of 10
  if (paragraphs.length === 1 && paragraphs[0]!.split('\n').length > 15) {
    const all = paragraphs[0]!.split('\n');
    const chunks: string[] = [];
    for (let i = 0; i < all.length; i += 10) chunks.push(all.slice(i, i + 10).join('\n'));
    return chunks;
  }
  return paragraphs;
}

// ── Main ─────────────────────────────────────────────────────────────────────

interface BuildResult { unit: UnitDef; outputFile: string; source: string; paragraphCount: number; extraFlagged: number; }

function buildUnit(unit: UnitDef): BuildResult {
  const folder = findFolder(unit.folderGlob);
  if (!folder) throw new Error(`Folder not found for: ${unit.folderGlob}`);

  const paragraphs: Array<{ text: string; extra: boolean }> = [];
  let sourceDesc = '';

  if (!unit.glossaryOnly) {
    const primaryFile =
      (unit.primaryTextHebrew && existsSync(join(folder, unit.primaryTextHebrew)))
        ? join(folder, unit.primaryTextHebrew)
        : unit.primaryTextFallback ? join(folder, unit.primaryTextFallback) : null;
    if (primaryFile && existsSync(primaryFile)) {
      sourceDesc = primaryFile.split('/').pop()!;
      const paras = splitIntoParagraphs(cleanMarkdown(readFileSync(primaryFile, 'utf-8')));
      for (const p of paras) paragraphs.push({ text: p, extra: isExtraCards(p) });
    } else {
      sourceDesc = '(no primary text)';
    }
  }

  if (unit.glossaryFile) {
    const gPath = join(folder, unit.glossaryFile);
    if (existsSync(gPath)) {
      sourceDesc = sourceDesc ? sourceDesc + ' + ' + unit.glossaryFile : unit.glossaryFile;
      for (const gp of parseGlossary(gPath)) paragraphs.push({ text: gp, extra: true });
    }
  }

  if (paragraphs.length === 0) throw new Error(`No paragraphs for ${unit.slug}`);

  const header = [`[Meta]`, `thinker: ${unit.thinker}`, `work: ${unit.work}`, `parent-deck: ${PARENT_DECK}`, '', '[Content]'].join('\n');
  const contentParts = paragraphs.map(({ text, extra }) => `${extra ? '---+' : '---'}\n[[SUBDECK - ${unit.subdeck}]]\n${text}`);
  const fullContent = header + '\n' + contentParts.join('\n');

  const outputFile = join(DOCS_OUT, `${unit.slug}.txt`);
  writeFileSync(outputFile, fullContent, 'utf-8');

  return { unit, outputFile, source: sourceDesc, paragraphCount: paragraphs.length, extraFlagged: paragraphs.filter(p => p.extra).length };
}

async function main() {
  console.log('=== build-docs.ts — Political Philosophy Anki Converter ===\n');
  mkdirSync(DOCS_OUT, { recursive: true });
  const results: BuildResult[] = [];
  const errors: string[] = [];

  for (const unit of UNITS) {
    try {
      const r = buildUnit(unit);
      results.push(r);
      const pct = Math.round((r.extraFlagged / r.paragraphCount) * 100);
      console.log(`✓ ${unit.slug}`);
      console.log(`  source:     ${r.source}`);
      console.log(`  paragraphs: ${r.paragraphCount}  (${r.extraFlagged} extra / ${pct}%)`);
      console.log(`  output:     ${r.outputFile}\n`);
    } catch (err) {
      const msg = `✗ ${unit.slug}: ${(err as Error).message}`;
      errors.push(msg);
      console.error(msg);
    }
  }

  console.log('=== SUMMARY ===');
  console.log(`Units processed: ${results.length}/${UNITS.length}`);
  const total = results.reduce((s, r) => s + r.paragraphCount, 0);
  const totalX = results.reduce((s, r) => s + r.extraFlagged, 0);
  console.log(`Total paragraphs: ${total}  (${totalX} extra / ${Math.round((totalX/total)*100)}%)`);
  console.log('\nFiles written:');
  for (const r of results) console.log(`  ${r.outputFile}`);
  if (errors.length) { console.error('\nErrors:', errors); process.exit(1); }
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
