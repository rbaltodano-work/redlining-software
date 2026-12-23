// Redline engine: compares two drafts and returns a structured change model.
// Pure TypeScript with no DOM or Node APIs, so the same code runs in the browser, React Native and Node.
//
// Two passes:
//   1. Align paragraphs. Identical paragraphs (after whitespace normalisation) anchor the alignment.
//   2. Inside each gap between anchors, pair deleted and inserted paragraphs that are similar enough to be
//      "the same paragraph, edited", and diff those word by word. Unpaired ones are whole-paragraph
//      insertions or deletions.

import { diffArrays } from 'diff';
import type { PlacedComment } from './comments.ts';
import { clauseLabel, countWords, evenQuotes, unlabelled } from './text.ts';

export { clauseLabel, evenQuotes };

/** A stretch of a paragraph's text with one character formatting. Font, size and colour are left out where the
 * text is in the draft's own body font, size and colour. */
export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  /** Struck through in the draft itself (not by the redline). */
  strike?: boolean;
  /** Font family, as Word names it ("Arial"). */
  font?: string;
  /** Size in points. */
  sizePt?: number;
  /** Text colour: six hex digits, upper case, no "#" (as Word writes it, "1F3864"). */
  color?: string;
}

/** A paragraph's alignment other than left (the default, left out). */
export type Align = 'center' | 'right' | 'justify';

export interface Paragraph {
  text: string;
  /** Character formatting, when the paragraph has any: runs whose texts join to `text`. Left out for plain text. */
  runs?: TextRun[];
  /** Left out for left-aligned. */
  align?: Align;
  /** Comments on it, as in Word's margin (comments.ts). No part of its wording. */
  comments?: PlacedComment[];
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

/** Each block carries its paragraph's alignment (the revised draft's, for an edit; the original's, for a removal).
 * A paragraph moved elsewhere in the draft, its words unchanged (bar its clause number), is a removal where it was
 * and an insertion where it went, each naming the other's block (`movedTo`, `movedFrom`). */
export type Block =
  | { kind: 'equal'; text: string; runs?: TextRun[]; align?: Align; originalIndex: number; revisedIndex: number }
  | { kind: 'insert'; text: string; runs?: TextRun[]; align?: Align; revisedIndex: number; movedFrom?: number }
  | { kind: 'delete'; text: string; runs?: TextRun[]; align?: Align; originalIndex: number; movedTo?: number }
  | { kind: 'modify'; segments: Segment[]; align?: Align; originalIndex: number; revisedIndex: number };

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

  // A paragraph whose words are the same but formatted differently is not the same paragraph: it is paired as an edit.
  const parts = diffArrays(pa.map(alignKey), pb.map(alignKey));
  // Moved paragraphs are found first and kept out of the pairing, so none is taken for an edit of a neighbour.
  const moves = findMoves(parts, a, b);
  const flushGap = () => {
    // Paragraphs with only their number changed are pairs already, and what is between two of them is paired on its own:
    // with a clause put in at the top of a long draft, every one after it is renumbered, and pairing them all against
    // each other would take seconds.
    const out: Block[] = [];
    const deleted = gapDeleted.filter((i) => !moves.from.has(i));
    const inserted = gapInserted.filter((i) => !moves.to.has(i));
    let d = 0;
    let n = 0;
    for (let k = 0; k < deleted.length; k++) {
      const j = moves.stay.get(deleted[k]!);
      if (j === undefined) continue;
      const m = inserted.indexOf(j, n);
      out.push(...pairGap(pa, pb, deleted.slice(d, k), inserted.slice(n, m), threshold), ...pairGap(pa, pb, [deleted[k]!], [j], threshold));
      d = k + 1;
      n = m + 1;
    }
    out.push(...pairGap(pa, pb, deleted.slice(d), inserted.slice(n), threshold));
    for (const i of gapDeleted) if (moves.from.has(i)) place(out, { kind: 'delete', text: a[i] ?? '', ...withRuns(pa[i]), originalIndex: i });
    for (const i of gapInserted) if (moves.to.has(i)) place(out, { kind: 'insert', text: b[i] ?? '', ...withRuns(pb[i]), revisedIndex: i });
    blocks.push(...out);
    gapDeleted = [];
    gapInserted = [];
  };

  for (const part of parts) {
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

  // Each half of a move names the other's block.
  const blockOfDeleted = new Map<number, number>();
  const blockOfInserted = new Map<number, number>();
  blocks.forEach((bl, k) => {
    if (bl.kind === 'delete' && moves.from.has(bl.originalIndex)) blockOfDeleted.set(bl.originalIndex, k);
    if (bl.kind === 'insert' && moves.to.has(bl.revisedIndex)) blockOfInserted.set(bl.revisedIndex, k);
  });
  for (const bl of blocks) {
    if (bl.kind === 'delete' && moves.from.has(bl.originalIndex)) bl.movedTo = blockOfInserted.get(moves.from.get(bl.originalIndex)!)!;
    if (bl.kind === 'insert' && moves.to.has(bl.revisedIndex)) bl.movedFrom = blockOfDeleted.get(moves.to.get(bl.revisedIndex)!)!;
  }

  return { blocks, stats: computeStats(blocks) };
}

/** Fewest words a paragraph needs to count as moved: shorter ones ("Signed:", "Schedule A") recur by chance. */
const MOVE_MIN_WORDS = 4;

/** A paragraph's words for spotting a move: its clause number left out (a moved clause is renumbered), and case,
 * quotes and spacing evened out. */
function moveKey(text: string): string {
  return normalize(evenQuotes(unlabelled(text))).toLowerCase();
}

/** Paragraphs taken out in one place and put in at another with the same words: original index ↔ revised index. Those
 * that stayed in their place, with only their number changed, are in `stay`. */
function findMoves(parts: { value: string[]; added?: boolean; removed?: boolean }[], a: string[], b: string[]) {
  // Each removed and added paragraph with the gap (between unchanged paragraphs) it is in.
  const removed: { i: number; gap: number }[] = [];
  const added: { i: number; gap: number }[] = [];
  let ai = 0;
  let bi = 0;
  let gap = 0;
  for (const part of parts) {
    const n = part.value.length;
    if (part.removed) for (let k = 0; k < n; k++) removed.push({ i: ai++, gap });
    else if (part.added) for (let k = 0; k < n; k++) added.push({ i: bi++, gap });
    else {
      ai += n;
      bi += n;
      gap++;
    }
  }
  const waiting = new Map<string, { i: number; gap: number }[]>();
  for (const r of removed) {
    const text = a[r.i] ?? '';
    if (countWords(text) < MOVE_MIN_WORDS) continue;
    const key = moveKey(text);
    waiting.set(key, [...(waiting.get(key) ?? []), r]);
  }
  // Paragraphs with the same words taken out and put back: [original index, revised index, same gap].
  const matches: [number, number, boolean][] = [];
  for (const { i: j, gap: g } of added) {
    const text = b[j] ?? '';
    if (countWords(text) < MOVE_MIN_WORDS) continue;
    const list = waiting.get(moveKey(text));
    if (!list?.length) continue;
    // One in the same gap first: it may not have moved at all.
    const k = Math.max(0, list.findIndex((r) => r.gap === g));
    const [r] = list.splice(k, 1);
    matches.push([r!.i, j, r!.gap === g]);
  }
  // Across an unchanged paragraph, it has moved. Within one gap, the most that stay in order stay put (only their
  // number changed: an edit), and the rest have moved.
  const stay = new Set(inOrder(matches.filter((m) => m[2])));
  const from = new Map<number, number>();
  const to = new Map<number, number>();
  for (const m of matches) {
    if (stay.has(m)) continue;
    from.set(m[0], m[1]);
    to.set(m[1], m[0]);
  }
  return { from, to, stay: new Map([...stay].map((m) => [m[0], m[1]] as const)) };
}

/** The longest run of pairs, in original order, whose revised indices also rise. */
function inOrder<T extends [number, number, ...unknown[]]>(pairs: T[]): T[] {
  const sorted = [...pairs].sort((x, y) => x[0] - y[0]);
  const len = sorted.map(() => 1);
  const prev = sorted.map(() => -1);
  for (let i = 0; i < sorted.length; i++) {
    for (let k = 0; k < i; k++) {
      if (sorted[k]![1] < sorted[i]![1] && len[k]! + 1 > len[i]!) {
        len[i] = len[k]! + 1;
        prev[i] = k;
      }
    }
  }
  let at = len.indexOf(Math.max(0, ...len));
  const out: T[] = [];
  for (; at !== -1; at = prev[at]!) out.push(sorted[at]!);
  return out.reverse();
}

/** Puts a moved paragraph's block among a gap's blocks in document order: before the first block after it. */
function place(out: Block[], block: Block & { kind: 'delete' | 'insert' }) {
  const at =
    block.kind === 'delete'
      ? out.findIndex((x) => (x.kind === 'delete' || x.kind === 'modify') && x.originalIndex > block.originalIndex)
      : out.findIndex((x) => (x.kind === 'insert' || x.kind === 'modify') && x.revisedIndex > block.revisedIndex);
  if (at === -1) out.push(block);
  else out.splice(at, 0, block);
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
      out.push({
        kind: 'modify',
        segments: diffParagraphs(pa[di] ?? { text: '' }, pb[ri] ?? { text: '' }),
        ...withAlign(pb[ri]),
        originalIndex: di,
        revisedIndex: ri,
      });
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
 * taken out and put back in, so formatting edits are seen like any other. Segments carry their formatting. A
 * paragraph whose alignment changed is a formatting change of all of it: shown as taken out and put back whole.
 */
export function diffParagraphs(original: Paragraph, revised: Paragraph): Segment[] {
  const ta = formattedTokens(original);
  const tb = formattedTokens(revised);
  const key = (k: Token) => (k.f ? `${k.f}\u0001${k.t}` : k.t);
  const realigned = (original.align ?? '') !== (revised.align ?? '');
  const keyA = realigned ? (k: Token) => `${original.align ?? 'left'}\u0003${key(k)}` : key;
  const keyB = realigned ? (k: Token) => `${revised.align ?? 'left'}\u0003${key(k)}` : key;
  const parts: { kind: SegmentKind; tokens: Token[] }[] = [];
  let ia = 0;
  let ib = 0;
  for (const part of diffArrays(ta.map(keyA), tb.map(keyB))) {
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

/** A run's formatting as a short key, "" for none: "b", "i", "u", "x" (struck) and their combinations, then the font ("\u0002f"),
 * size ("\u0002s") and colour ("\u0002c") when it has them. The PDF writer reads the same keys (`formatOf`). */
export function formatKey(r: Omit<TextRun, 'text'>): string {
  let k = (r.bold ? 'b' : '') + (r.italic ? 'i' : '') + (r.underline ? 'u' : '') + (r.strike ? 'x' : '');
  if (r.font) k += `\u0002f${r.font}`;
  if (r.sizePt) k += `\u0002s${r.sizePt}`;
  if (r.color) k += `\u0002c${r.color.toUpperCase()}`;
  return k;
}
/** The formatting a key stands for. */
export function formatOf(k: string): Omit<TextRun, 'text'> {
  const [flags = '', ...rest] = k.split('\u0002');
  const f: Omit<TextRun, 'text'> = {
    ...(flags.includes('b') && { bold: true }),
    ...(flags.includes('i') && { italic: true }),
    ...(flags.includes('u') && { underline: true }),
    ...(flags.includes('x') && { strike: true }),
  };
  for (const part of rest) {
    const v = part.slice(1);
    if (part[0] === 'f') f.font = v;
    else if (part[0] === 's') f.sizePt = Number(v);
    else if (part[0] === 'c') f.color = v;
  }
  return f;
}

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

const withAlign = (p: Paragraph | undefined): { align?: Align } => (p?.align ? { align: p.align } : {});
/** A paragraph's runs (when formatted) and alignment (when not left), for its block. */
const withRuns = (p: Paragraph | undefined): { runs?: TextRun[]; align?: Align } => {
  const runs = normalizeRuns(p?.runs);
  return { ...(runs && { runs }), ...withAlign(p) };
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
 * carry which formatting, and its alignment when not left. A plain left-aligned paragraph's key is its text alone. */
function alignKey(p: Paragraph): string {
  const text = normalize(p.text) + (p.align ? `\u0003${p.align}` : '');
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
    // A moved paragraph counts as a change where it went and where it was, but its words are not new.
    switch (block.kind) {
      case 'insert':
        stats.paragraphsInserted++;
        if (block.movedFrom === undefined) stats.wordsInserted += countWords(block.text);
        break;
      case 'delete':
        stats.paragraphsDeleted++;
        if (block.movedTo === undefined) stats.wordsDeleted += countWords(block.text);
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

export { summarizeChanges, clauseOf, noiseOf, type ChangeSummary, type Noise, type SummaryOptions } from './summary.ts';
export { changesBySection, type ChangeSection, type SectionChange } from './sections.ts';
export {
  CommentKeeper,
  addComment,
  carryComments,
  commentsIn,
  editComment,
  gatherComments,
  newCommentId,
  type Comment,
  type CommentNote,
  type LostComment,
  type PlacedComment,
} from './comments.ts';
export { findBlanks, type TextSpot } from './checks.ts';
export { paragraphHistory, provenance, reopenedPoints, searchHistory, type Provenance, type Reopened, type SearchHit, type SearchResult, type Version } from './history.ts';
export { mergeDrafts, mergeWords, type MergedParagraph, type MergeResult } from './merge.ts';
export { triageChanges, definedTerms, definitionsIn, type Signal, type TriageItem, type TriagePlan } from './triage.ts';
export { respondTo } from './respond.ts';
export { termsOverTime, type TermTrack, type TermValue } from './terms.ts';
export { followUp, type FollowUp } from './follow.ts';
export { clauseLedger, whatStuck, type DraftStanding, type Ledger, type LedgerCell, type LedgerLine, type LedgerRow } from './ledger.ts';
export { sinceFirst, editsBetween, inOneRun, type NetChange, type NetEdit, type NetPart } from './net.ts';
