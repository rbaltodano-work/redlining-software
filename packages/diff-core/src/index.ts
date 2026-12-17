// Redline engine: compares two drafts and returns a structured change model.
// Pure TypeScript with no DOM or Node APIs, so the same code runs in the browser, React Native and Node.
//
// Two passes:
//   1. Align paragraphs. Identical paragraphs (after whitespace normalisation) anchor the alignment.
//   2. Inside each gap between anchors, pair deleted and inserted paragraphs that are similar enough to be
//      "the same paragraph, edited", and diff those word by word. Unpaired ones are whole-paragraph
//      insertions or deletions.

import { diffArrays } from 'diff';

/** A stretch of a paragraph's text with one character formatting. */
export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface Paragraph {
  text: string;
  /** Character formatting, when the paragraph has any: runs whose texts join to `text`. Left out for plain text. */
  runs?: TextRun[];
}

export interface DocumentText {
  paragraphs: Paragraph[];
}

export type SegmentKind = 'equal' | 'insert' | 'delete';

export interface Segment {
  kind: SegmentKind;
  text: string;
  /** Its formatting, when any of it is formatted (as Paragraph.runs). */
  runs?: TextRun[];
}

export type Block =
  | { kind: 'equal'; text: string; runs?: TextRun[]; originalIndex: number; revisedIndex: number }
  | { kind: 'insert'; text: string; runs?: TextRun[]; revisedIndex: number }
  | { kind: 'delete'; text: string; runs?: TextRun[]; originalIndex: number }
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
const LOCAL_EDIT_THRESHOLD = 0.3;

export function compareDocuments(
  original: DocumentText,
  revised: DocumentText,
  options: CompareOptions = {},
): Redline {
  const threshold = options.pairingThreshold ?? DEFAULT_PAIRING_THRESHOLD;
  const pa = original.paragraphs;
  const pb = revised.paragraphs;
  const a = pa.map((p) => p.text);
  const b = pb.map((p) => p.text);

  const blocks: Block[] = [];
  let ai = 0;
  let bi = 0;
  let gapDeleted: number[] = [];
  let gapInserted: number[] = [];

  const flushGap = () => {
    blocks.push(...pairGap(pa, pb, gapDeleted, gapInserted, threshold));
    gapDeleted = [];
    gapInserted = [];
  };

  // A paragraph whose words are the same but formatted differently is not the same paragraph: it is paired as an edit.
  for (const part of diffArrays(pa.map(alignKey), pb.map(alignKey))) {
    const count = part.value.length;
    if (part.removed) {
      for (let k = 0; k < count; k++) gapDeleted.push(ai++);
    } else if (part.added) {
      for (let k = 0; k < count; k++) gapInserted.push(bi++);
    } else {
      flushGap();
      for (let k = 0; k < count; k++) {
        // Show the revised text: it can differ from the original in whitespace only.
        blocks.push({ kind: 'equal', text: b[bi] ?? '', ...withRuns(pb[bi]), originalIndex: ai++, revisedIndex: bi++ });
      }
    }
  }
  flushGap();

  return { blocks, stats: computeStats(blocks) };
}

/**
 * Pair similar paragraphs inside one gap, keeping document order. A missed pair is the costly mistake: the
 * reviewer then sees a whole paragraph struck out and retyped, and every small edit inside it is hidden.
 *
 *   1. Pair the confident matches (`threshold`), choosing the order-preserving set with the highest total
 *      similarity, so one paragraph cannot take another's partner.
 *   2. Those pairs split the gap into small stretches. A short stretch between two fixed points is a local edit,
 *      so its paragraphs are paired at the lower `LOCAL_EDIT_THRESHOLD`: a heavily negotiated clause next to
 *      another edited clause is still shown as one edited paragraph.
 */
function pairGap(
  pa: Paragraph[],
  pb: Paragraph[],
  deleted: number[],
  inserted: number[],
  threshold: number,
): Block[] {
  const a = pa.map((p) => p.text);
  const b = pb.map((p) => p.text);
  const n = deleted.length;
  const m = inserted.length;
  const bagsA = deleted.map((di) => wordBag(a[di] ?? ''));
  const bagsB = inserted.map((ri) => wordBag(b[ri] ?? ''));
  const score = new Float64Array(n * m);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) score[i * m + j] = bagSimilarity(bagsA[i]!, bagsB[j]!);

  const low = Math.min(threshold, LOCAL_EDIT_THRESHOLD);
  const pairs = alignPairs(score, m, 0, n, 0, m, threshold);
  const all: Array<[number, number]> = [];
  let pi = 0;
  let pj = 0;
  for (const [i, j] of [...pairs, [n, m] as [number, number]]) {
    if (i - pi <= LOCAL_STRETCH && j - pj <= LOCAL_STRETCH) all.push(...alignPairs(score, m, pi, i, pj, j, low));
    if (i < n) all.push([i, j]);
    pi = i + 1;
    pj = j + 1;
  }

  const out: Block[] = [];
  pi = 0;
  pj = 0;
  for (const [i, j] of [...all, [n, m] as [number, number]]) {
    for (; pi < i; pi++) out.push({ kind: 'delete', text: a[deleted[pi]!] ?? '', ...withRuns(pa[deleted[pi]!]), originalIndex: deleted[pi]! });
    for (; pj < j; pj++) out.push({ kind: 'insert', text: b[inserted[pj]!] ?? '', ...withRuns(pb[inserted[pj]!]), revisedIndex: inserted[pj]! });
    if (i < n) {
      const di = deleted[i]!;
      const ri = inserted[j]!;
      out.push({ kind: 'modify', segments: diffParagraphs(pa[di] ?? { text: '' }, pb[ri] ?? { text: '' }), originalIndex: di, revisedIndex: ri });
    }
    pi = i + 1;
    pj = j + 1;
  }
  return out;
}

/** Most paragraphs on either side of a stretch that still counts as a local edit (see `pairGap`). */
const LOCAL_STRETCH = 3;

/**
 * Order-preserving pairing of deleted rows [i0, i1) with inserted columns [j0, j1) that maximises the total
 * similarity of the pairs, counting only pairs at or above `min`. `score` is row-major with `width` columns.
 */
function alignPairs(
  score: Float64Array,
  width: number,
  i0: number,
  i1: number,
  j0: number,
  j1: number,
  min: number,
): Array<[number, number]> {
  const rows = i1 - i0;
  const cols = j1 - j0;
  if (rows <= 0 || cols <= 0) return [];
  const stride = cols + 1;
  const best = new Float64Array((rows + 1) * stride);
  for (let i = 1; i <= rows; i++) {
    for (let j = 1; j <= cols; j++) {
      const s = score[(i0 + i - 1) * width + (j0 + j - 1)]!;
      const paired = s >= min ? best[(i - 1) * stride + j - 1]! + s : -1;
      best[i * stride + j] = Math.max(paired, best[(i - 1) * stride + j]!, best[i * stride + j - 1]!);
    }
  }
  const pairs: Array<[number, number]> = [];
  for (let i = rows, j = cols; i > 0 && j > 0; ) {
    const here = best[i * stride + j]!;
    const s = score[(i0 + i - 1) * width + (j0 + j - 1)]!;
    if (s >= min && here === best[(i - 1) * stride + j - 1]! + s) {
      pairs.push([i0 + i - 1, j0 + j - 1]);
      i--;
      j--;
    } else if (here === best[(i - 1) * stride + j]!) i--;
    else j--;
  }
  return pairs.reverse();
}

/** Word-level diff of one paragraph's text. Adjacent segments of the same kind are merged. */
export function diffWords(original: string, revised: string): Segment[] {
  return diffParagraphs({ text: original }, { text: revised });
}

/**
 * Word-level diff of one paragraph, formatting included: a word whose formatting changed (made bold, say) is shown as
 * taken out and put back in, so formatting edits are seen like any other. Segments carry their formatting.
 */
export function diffParagraphs(original: Paragraph, revised: Paragraph): Segment[] {
  const ta = formattedTokens(original);
  const tb = formattedTokens(revised);
  const key = (k: Token) => (k.f ? `${k.f}\u0001${k.t}` : k.t);
  const parts: { kind: SegmentKind; tokens: Token[] }[] = [];
  let ia = 0;
  let ib = 0;
  for (const part of diffArrays(ta.map(key), tb.map(key))) {
    const kind: SegmentKind = part.added ? 'insert' : part.removed ? 'delete' : 'equal';
    const n = part.value.length;
    let tokens: Token[];
    if (part.removed) tokens = ta.slice(ia, (ia += n));
    else if (part.added) tokens = tb.slice(ib, (ib += n));
    else {
      ia += n;
      tokens = tb.slice(ib, (ib += n)); // the revised draft's, as for equal paragraphs
    }
    const last = parts.at(-1);
    if (last && last.kind === kind) last.tokens.push(...tokens);
    else parts.push({ kind, tokens });
  }
  return parts.map(({ kind, tokens }) => {
    const seg: Segment = { kind, text: tokens.map((k) => k.t).join('') };
    const runs = tokens.some((k) => k.f) ? normalizeRuns(tokens.map((k) => ({ text: k.t, ...formatOf(k.f) }))) : undefined;
    if (runs) seg.runs = runs;
    return seg;
  });
}

// ---- character formatting

/** A run's formatting as a short key: "b", "i", "u" and their combinations, "" for none. */
const formatKey = (r: TextRun) => (r.bold ? 'b' : '') + (r.italic ? 'i' : '') + (r.underline ? 'u' : '');
/** The formatting a key stands for. */
const formatOf = (k: string): Omit<TextRun, 'text'> => ({
  ...(k.includes('b') && { bold: true }),
  ...(k.includes('i') && { italic: true }),
  ...(k.includes('u') && { underline: true }),
});

/** Runs tidied: empty ones dropped, neighbours with the same formatting joined; undefined when none is formatted. */
export function normalizeRuns(runs: TextRun[] | undefined): TextRun[] | undefined {
  if (!runs) return undefined;
  const out: TextRun[] = [];
  for (const r of runs) {
    if (!r.text) continue;
    const f = formatKey(r);
    const last = out.at(-1);
    if (last && formatKey(last) === f) last.text += r.text;
    else out.push({ text: r.text, ...formatOf(f) });
  }
  return out.some((r) => formatKey(r) !== '') ? out : undefined;
}

/** A paragraph's text as runs: its own when it is formatted, else one plain run. */
export function runsOf(p: { text: string; runs?: TextRun[] }): TextRun[] {
  return normalizeRuns(p.runs) ?? (p.text ? [{ text: p.text }] : []);
}

const withRuns = (p: Paragraph | undefined): { runs?: TextRun[] } => {
  const runs = normalizeRuns(p?.runs);
  return runs ? { runs } : {};
};

interface Token {
  t: string;
  /** formatKey of the run it came from. */
  f: string;
}

/** Tokens (as `tokenize`) each with its formatting. A word split between two formattings is two tokens. */
function formattedTokens(p: Paragraph): Token[] {
  const runs = normalizeRuns(p.runs);
  if (!runs) return tokenize(p.text).map((t) => ({ t, f: '' }));
  return runs.flatMap((r) => tokenize(r.text).map((t) => ({ t, f: formatKey(r) })));
}

/** What aligns paragraphs: the text with its whitespace evened out, and for a formatted paragraph, which of its words
 * carry which formatting. A plain paragraph's key is its text alone. */
function alignKey(p: Paragraph): string {
  const text = normalize(p.text);
  if (!normalizeRuns(p.runs)) return text;
  const words = formattedTokens(p).filter((k) => /\S/.test(k.t));
  return `${text}\u0000${words.map((k) => k.f).join(',')}`;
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
  return bagSimilarity(wordBag(x), wordBag(y));
}

interface WordBag {
  counts: Map<string, number>;
  size: number;
}

function wordBag(text: string): WordBag {
  const counts = new Map<string, number>();
  const list = words(text);
  for (const w of list) counts.set(w, (counts.get(w) ?? 0) + 1);
  return { counts, size: list.length };
}

function bagSimilarity(x: WordBag, y: WordBag): number {
  if (x.size === 0 && y.size === 0) return 1;
  if (x.size === 0 || y.size === 0) return 0;
  const [small, large] = x.counts.size <= y.counts.size ? [x, y] : [y, x];
  let common = 0;
  for (const [w, c] of small.counts) common += Math.min(c, large.counts.get(w) ?? 0);
  return (2 * common) / (x.size + y.size);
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

export { summarizeChanges, type ChangeSummary, type SummaryOptions } from './summary.ts';
