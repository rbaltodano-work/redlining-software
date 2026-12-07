// Redline engine: compares two drafts and returns a structured change model.
// Pure TypeScript with no DOM or Node APIs, so the same code runs in the browser, React Native and Node.
//
// Two passes:
//   1. Align paragraphs. Identical paragraphs (after whitespace normalisation) anchor the alignment.
//   2. Inside each gap between anchors, pair deleted and inserted paragraphs that are similar enough to be
//      "the same paragraph, edited", and diff those word by word. Unpaired ones are whole-paragraph
//      insertions or deletions.

import { diffArrays } from 'diff';

export interface Paragraph {
  text: string;
}

export interface DocumentText {
  paragraphs: Paragraph[];
}

export type SegmentKind = 'equal' | 'insert' | 'delete';

export interface Segment {
  kind: SegmentKind;
  text: string;
}

export type Block =
  | { kind: 'equal'; text: string; originalIndex: number; revisedIndex: number }
  | { kind: 'insert'; text: string; revisedIndex: number }
  | { kind: 'delete'; text: string; originalIndex: number }
  | { kind: 'modify'; segments: Segment[]; originalIndex: number; revisedIndex: number };

export interface RedlineStats {
  paragraphsModified: number;
  paragraphsInserted: number;
  paragraphsDeleted: number;
  wordsInserted: number;
  wordsDeleted: number;
}

export interface Redline {
  blocks: Block[];
  stats: RedlineStats;
}

export interface CompareOptions {
  /**
   * How alike two paragraphs must be (0–1, by shared words) to be shown as one edited paragraph
   * rather than a deletion plus an insertion. Default 0.5.
   */
  pairingThreshold?: number;
}

const DEFAULT_PAIRING_THRESHOLD = 0.5;
const ONE_FOR_ONE_THRESHOLD = 0.3;

export function compareDocuments(
  original: DocumentText,
  revised: DocumentText,
  options: CompareOptions = {},
): Redline {
  const threshold = options.pairingThreshold ?? DEFAULT_PAIRING_THRESHOLD;
  const a = original.paragraphs.map((p) => p.text);
  const b = revised.paragraphs.map((p) => p.text);

  const blocks: Block[] = [];
  let ai = 0;
  let bi = 0;
  let gapDeleted: number[] = [];
  let gapInserted: number[] = [];

  const flushGap = () => {
    blocks.push(...pairGap(a, b, gapDeleted, gapInserted, threshold));
    gapDeleted = [];
    gapInserted = [];
  };

  for (const part of diffArrays(a.map(normalize), b.map(normalize))) {
    const count = part.value.length;
    if (part.removed) {
      for (let k = 0; k < count; k++) gapDeleted.push(ai++);
    } else if (part.added) {
      for (let k = 0; k < count; k++) gapInserted.push(bi++);
    } else {
      flushGap();
      for (let k = 0; k < count; k++) {
        // Show the revised text: it can differ from the original in whitespace only.
        blocks.push({ kind: 'equal', text: b[bi] ?? '', originalIndex: ai++, revisedIndex: bi++ });
      }
    }
  }
  flushGap();

  return { blocks, stats: computeStats(blocks) };
}

/** Pair similar paragraphs inside one gap, keeping document order. */
function pairGap(
  a: string[],
  b: string[],
  deleted: number[],
  inserted: number[],
  threshold: number,
): Block[] {
  const out: Block[] = [];
  let next = 0; // first inserted paragraph not yet emitted
  // One paragraph replaced by one other in the same spot is very likely an edit, so it needs less in common.
  if (deleted.length === 1 && inserted.length === 1) threshold = Math.min(threshold, ONE_FOR_ONE_THRESHOLD);

  for (const di of deleted) {
    const original = a[di] ?? '';
    let best = -1;
    let bestScore = threshold;
    for (let k = next; k < inserted.length; k++) {
      const score = similarity(original, b[inserted[k]!] ?? '');
      if (score >= bestScore) {
        best = k;
        bestScore = score;
      }
    }
    if (best === -1) {
      out.push({ kind: 'delete', text: original, originalIndex: di });
      continue;
    }
    for (; next < best; next++) {
      const ri = inserted[next]!;
      out.push({ kind: 'insert', text: b[ri] ?? '', revisedIndex: ri });
    }
    const ri = inserted[best]!;
    out.push({ kind: 'modify', segments: diffWords(original, b[ri] ?? ''), originalIndex: di, revisedIndex: ri });
    next = best + 1;
  }
  for (; next < inserted.length; next++) {
    const ri = inserted[next]!;
    out.push({ kind: 'insert', text: b[ri] ?? '', revisedIndex: ri });
  }
  return out;
}

/** Word-level diff of one paragraph. Adjacent segments of the same kind are merged. */
export function diffWords(original: string, revised: string): Segment[] {
  const segments: Segment[] = [];
  for (const part of diffArrays(tokenize(original), tokenize(revised))) {
    const kind: SegmentKind = part.added ? 'insert' : part.removed ? 'delete' : 'equal';
    const text = part.value.join('');
    const last = segments.at(-1);
    if (last && last.kind === kind) last.text += text;
    else segments.push({ kind, text });
  }
  return segments;
}

// A word keeps punctuation that sits between letters or digits ("1,000", "3.2(a)" → "3.2", "Tenant's", "2026-12-07"),
// so an amount or section number changes as a whole. Other punctuation and whitespace runs are tokens of their own.
const TOKEN = /[\p{L}\p{N}](?:[\p{L}\p{N}]|[.,'’\-/:](?=[\p{L}\p{N}]))*|\s+|[^\s\p{L}\p{N}]/gu;

/** Splits text into words, whitespace runs and single punctuation marks; joining the tokens gives the text back. */
export function tokenize(text: string): string[] {
  return text.match(TOKEN) ?? [];
}

/** Share of words two paragraphs have in common (Dice coefficient over word multisets), 0–1. */
export function similarity(x: string, y: string): number {
  const wx = words(x);
  const wy = words(y);
  if (wx.length === 0 && wy.length === 0) return 1;
  if (wx.length === 0 || wy.length === 0) return 0;
  const counts = new Map<string, number>();
  for (const w of wx) counts.set(w, (counts.get(w) ?? 0) + 1);
  let common = 0;
  for (const w of wy) {
    const c = counts.get(w) ?? 0;
    if (c > 0) {
      common++;
      counts.set(w, c - 1);
    }
  }
  return (2 * common) / (wx.length + wy.length);
}

function computeStats(blocks: Block[]): RedlineStats {
  const stats: RedlineStats = {
    paragraphsModified: 0,
    paragraphsInserted: 0,
    paragraphsDeleted: 0,
    wordsInserted: 0,
    wordsDeleted: 0,
  };
  for (const block of blocks) {
    switch (block.kind) {
      case 'insert':
        stats.paragraphsInserted++;
        stats.wordsInserted += countWords(block.text);
        break;
      case 'delete':
        stats.paragraphsDeleted++;
        stats.wordsDeleted += countWords(block.text);
        break;
      case 'modify':
        stats.paragraphsModified++;
        for (const s of block.segments) {
          if (s.kind === 'insert') stats.wordsInserted += countWords(s.text);
          else if (s.kind === 'delete') stats.wordsDeleted += countWords(s.text);
        }
        break;
      case 'equal':
        break;
    }
  }
  return stats;
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function words(text: string): string[] {
  return tokenize(text.toLowerCase()).filter((t) => /^[\p{L}\p{N}]/u.test(t));
}

function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}
