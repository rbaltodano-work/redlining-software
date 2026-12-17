// Three-way merge (as `git merge`): two drafts each made from the same earlier one (say a colleague's markup and the
// client's), combined into one. Each is compared with the draft they share; a paragraph only one of them changed
// takes that change, and a paragraph both changed takes both when their edits touch different words. Where their
// edits overlap, or one took out a paragraph the other edited, it is a conflict, left for the reader to settle. A
// paragraph one markup moved (edited or not) goes where it was moved to, with the other markup's edits to it.

import { diffArrays } from 'diff';
import { compareDocuments, similarity, tokenize, type Align, type DocumentText, type Paragraph, type TextRun } from './index.ts';

export interface MergedParagraph {
  /** The paragraph as merged. For a conflict, "ours" (the first markup's) while it is unsettled, or empty if that one
   * took it out. */
  text: string;
  runs?: TextRun[];
  align?: Align;
  /** Where it comes from: as it was in the draft both started from; changed by one markup; changed the same way by
   * both; both markups' edits combined word by word (character formatting is not kept then); or a conflict. */
  from: 'base' | 'ours' | 'theirs' | 'both' | 'combined' | 'conflict';
  /** For a conflict: the paragraph in the draft both started from, and in each markup. Null where it isn't there
   * (put in by one markup only, or taken out). */
  conflict?: { base: Paragraph | null; ours: Paragraph | null; theirs: Paragraph | null };
}

export interface MergeResult {
  paragraphs: MergedParagraph[];
  conflicts: number;
}

/** What one markup did with each paragraph of the draft it started from, and what it put in before each. */
interface Side {
  fate: ({ kind: 'same' | 'edit' | 'moved'; p: Paragraph } | { kind: 'gone' })[];
  /** Paragraphs put in before the base paragraph at each index (the last index: after the last paragraph); for one
   * moved there, the base paragraph it was. */
  added: Map<number, { p: Paragraph; origin?: number }[]>;
}

/** How alike a paragraph taken out and one put in must be, their clause numbers aside, to be the same one moved and
 * edited. */
const MOVED_EDIT = 0.6;
const unnumbered = (t: string) => t.replace(/^\s*\d+[A-Za-z]?(?:\.\d+)*\.?\s+/, '');

function read(base: DocumentText, other: DocumentText): Side {
  const { blocks } = compareDocuments(base, other);
  // Paragraphs moved: as the engine found them (words unchanged), and those taken out in one place and put in at
  // another much alike, moved and edited. Revised index → base index.
  const movedFrom = new Map<number, number>();
  for (const b of blocks) if (b.kind === 'insert' && b.movedFrom !== undefined) {
    const was = blocks[b.movedFrom];
    if (was?.kind === 'delete') movedFrom.set(b.revisedIndex, was.originalIndex);
  }
  const gone = blocks.flatMap((b) => (b.kind === 'delete' && b.movedTo === undefined ? [b.originalIndex] : []));
  const put = blocks.flatMap((b) => (b.kind === 'insert' && b.movedFrom === undefined ? [b.revisedIndex] : []));
  const pairs = gone
    .flatMap((i) => put.map((j) => ({ i, j, s: similarity(unnumbered(base.paragraphs[i]!.text), unnumbered(other.paragraphs[j]!.text)) })))
    .filter((x) => x.s >= MOVED_EDIT)
    .sort((x, y) => y.s - x.s);
  const usedI = new Set<number>();
  for (const { i, j } of pairs) {
    if (usedI.has(i) || movedFrom.has(j)) continue;
    usedI.add(i);
    movedFrom.set(j, i);
  }

  const fate: Side['fate'] = base.paragraphs.map(() => ({ kind: 'gone' }));
  const added: Side['added'] = new Map();
  let next = 0;
  for (const b of blocks) {
    if (b.kind === 'insert') {
      const p = other.paragraphs[b.revisedIndex]!;
      const origin = movedFrom.get(b.revisedIndex);
      if (origin !== undefined) fate[origin] = { kind: 'moved', p };
      added.set(next, [...(added.get(next) ?? []), { p, ...(origin !== undefined && { origin }) }]);
      continue;
    }
    if (b.kind === 'equal') fate[b.originalIndex] = { kind: 'same', p: other.paragraphs[b.revisedIndex]! };
    else if (b.kind === 'modify') fate[b.originalIndex] = { kind: 'edit', p: other.paragraphs[b.revisedIndex]! };
    next = b.originalIndex + 1;
  }
  return { fate, added };
}

const same = (x: Paragraph, y: Paragraph) =>
  x.text === y.text && (x.align ?? '') === (y.align ?? '') && JSON.stringify(x.runs ?? null) === JSON.stringify(y.runs ?? null);

const kept = (p: Paragraph, from: MergedParagraph['from']): MergedParagraph => ({
  text: p.text,
  ...(p.runs && { runs: p.runs }),
  ...(p.align && { align: p.align }),
  from,
});

/** Combines two markups (`ours`, `theirs`) of the same draft (`base`). */
export function mergeDrafts(base: DocumentText, ours: DocumentText, theirs: DocumentText): MergeResult {
  const o = read(base, ours);
  const t = read(base, theirs);
  const out: MergedParagraph[] = [];
  let conflicts = 0;
  const conflict = (b: Paragraph | null, x: Paragraph | null, y: Paragraph | null) => {
    conflicts++;
    out.push({ text: x?.text ?? '', ...(x?.runs && { runs: x.runs }), ...(x?.align && { align: x.align }), from: 'conflict', conflict: { base: b, ours: x, theirs: y } });
  };

  // A paragraph moved by one markup (or both), with the other's changes to it, where the first to reach it moved it.
  const settled = new Set<number>();
  const moved = (origin: number, mine: Paragraph, other: Side['fate'][number], ours: boolean) => {
    settled.add(origin);
    const b = base.paragraphs[origin]!;
    const side = ours ? 'ours' : 'theirs';
    if (other.kind === 'same') return out.push(kept(mine, side));
    const [x, y] = ours ? [mine, other.kind === 'gone' ? null : other.p] : [other.kind === 'gone' ? null : other.p, mine];
    if (!x || !y) return conflict(b, x, y);
    if (same(x, y)) return out.push(kept(x, 'both'));
    const text = mergeWords(b.text, x.text, y.text);
    if (text === null) conflict(b, x, y);
    else out.push({ text, ...(mine.align && { align: mine.align }), from: 'combined' });
  };

  for (let i = 0; i <= base.paragraphs.length; i++) {
    // Paragraphs put in here: ours, then theirs, any both put in once.
    const mine = o.added.get(i) ?? [];
    const yours = t.added.get(i) ?? [];
    for (const a of mine) {
      if (a.origin !== undefined) moved(a.origin, a.p, t.fate[a.origin]!, true);
      else out.push(kept(a.p, yours.some((q) => q.origin === undefined && same(a.p, q.p)) ? 'both' : 'ours'));
    }
    for (const a of yours) {
      if (a.origin !== undefined) {
        if (!settled.has(a.origin)) moved(a.origin, a.p, o.fate[a.origin]!, false);
      } else if (!mine.some((q) => q.origin === undefined && same(a.p, q.p))) out.push(kept(a.p, 'theirs'));
    }
    if (i === base.paragraphs.length) break;

    const b = base.paragraphs[i]!;
    const x = o.fate[i]!;
    const y = t.fate[i]!;
    // Moved by either: taken care of where it was moved to (above, at its place, which may come later).
    if (x.kind === 'moved' || y.kind === 'moved') continue;
    if (x.kind === 'gone' && y.kind === 'gone') continue;
    if (x.kind === 'gone' || y.kind === 'gone') {
      // Taken out by one: gone, unless the other edited it.
      const other = x.kind === 'gone' ? y : x;
      if (other.kind === 'edit') conflict(b, x.kind === 'gone' ? null : x.p, y.kind === 'gone' ? null : y.p);
      continue;
    }
    if (x.kind === 'same' && y.kind === 'same') out.push(kept(x.p, 'base'));
    else if (y.kind === 'same') out.push(kept(x.p, 'ours'));
    else if (x.kind === 'same') out.push(kept(y.p, 'theirs'));
    else if (same(x.p, y.p)) out.push(kept(x.p, 'both'));
    else {
      const text = mergeWords(b.text, x.p.text, y.p.text);
      if (text === null) conflict(b, x.p, y.p);
      else out.push({ text, ...(x.p.align && { align: x.p.align }), from: 'combined' });
    }
  }
  return { paragraphs: out, conflicts };
}

/** A stretch of the base's tokens [start, end) that one side replaced with `tokens` (an insertion when start = end). */
interface Hunk {
  start: number;
  end: number;
  tokens: string[];
}

function hunks(base: string[], other: string[]): Hunk[] {
  const out: Hunk[] = [];
  let at = 0;
  let cur: Hunk | null = null;
  for (const part of diffArrays(base, other)) {
    if (part.added) (cur ??= { start: at, end: at, tokens: [] }).tokens.push(...part.value);
    else if (part.removed) {
      cur ??= { start: at, end: at, tokens: [] };
      at += part.value.length;
      cur.end = at;
    } else {
      if (cur) out.push(cur);
      cur = null;
      at += part.value.length;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** One paragraph edited by both sides, word by word: both sets of edits, or null where they touch the same words
 * (or words next to each other). */
export function mergeWords(base: string, ours: string, theirs: string): string | null {
  const b = tokenize(base);
  const all = [...hunks(b, tokenize(ours)), ...hunks(b, tokenize(theirs))].sort((x, y) => x.start - y.start || x.end - y.end);
  const taken: Hunk[] = [];
  for (const h of all) {
    const last = taken.at(-1);
    if (last && h.start <= last.end) {
      // The same edit made by both is taken once; any other edit that meets one already taken is a conflict.
      if (h.start === last.start && h.end === last.end && h.tokens.join('') === last.tokens.join('')) continue;
      return null;
    }
    taken.push(h);
  }
  const out: string[] = [];
  let at = 0;
  for (const h of taken) {
    out.push(...b.slice(at, h.start), ...h.tokens);
    at = h.end;
  }
  out.push(...b.slice(at));
  return out.join('');
}
