// A project's history, read the way Git reads a repository's. The drafts are in order and each round compares one
// draft with the next (`redlines[k]` compares draft k with draft k + 1). From those comparisons:
//   paragraphHistory  one paragraph's wording in every draft it is in              (git log -L)
//   provenance        which draft each paragraph's wording dates from               (git blame)
//   searchHistory     the rounds where some words came in or went out               (git log -S, "pickaxe")
//   reopenedPoints    changes that undo an earlier round's change                   (a revert)
// A paragraph is followed from draft to draft through its comparisons: the same paragraph unchanged, edited, or moved.

import type { Block, DocumentText, Redline, Segment } from './index.ts';
import { clauseOf, noiseOf } from './summary.ts';
import { evenQuotes } from './text.ts';

/** One paragraph's wording in one draft. */
export interface Version {
  /** The draft's index (0 for the first). */
  draft: number;
  /** The paragraph's index in that draft. */
  paragraph: number;
  text: string;
  /** How it got here: in the first draft; first put in, in this draft; changed from the draft before; moved there
   * unchanged; or as it was. */
  change: 'first' | 'added' | 'edited' | 'moved' | 'same';
  /** For any change but 'first' and 'same': its block in the round into this draft, `redlines[draft - 1]`. */
  block?: number;
}

const byRevised = new WeakMap<Redline, Map<number, number>>();
/** Where each of a round's revised paragraphs is in its comparison. Worked out once for each comparison: following every
 * paragraph of a long draft back asks for it thousands of times. */
const blocksByRevised = (r: Redline) => {
  let m = byRevised.get(r);
  if (m) return m;
  byRevised.set(r, (m = new Map()));
  for (const [i, b] of r.blocks.entries()) if (b.kind !== 'delete') m.set(b.revisedIndex, i);
  return m;
};

/** A paragraph of a round's revised draft and where it came from in the original: its block, and its paragraph there
 * (none for one first put in). A moved paragraph came from where it was. */
function parent(r: Redline, byRevised: Map<number, number>, p: number): { block: number; from: number | null; change: Version['change'] } {
  const block = byRevised.get(p)!;
  const b = r.blocks[block]!;
  if (b.kind === 'equal') return { block, from: b.originalIndex, change: 'same' };
  if (b.kind === 'modify') return { block, from: b.originalIndex, change: 'edited' };
  if (b.kind === 'insert' && b.movedFrom !== undefined) {
    const was = r.blocks[b.movedFrom];
    if (was?.kind === 'delete') return { block, from: was.originalIndex, change: 'moved' };
  }
  return { block, from: null, change: 'added' };
}

/**
 * One paragraph's wording in each draft it is in, oldest first: the paragraph `paragraph` of draft `draft` (the
 * latest by default), followed back through every round to the draft it was first put in.
 */
export function paragraphHistory(docs: DocumentText[], redlines: Redline[], paragraph: number, draft = docs.length - 1): Version[] {
  const out: Version[] = [];
  let p: number | null = paragraph;
  for (let d = draft; d >= 0 && p !== null; d--) {
    const text = docs[d]?.paragraphs[p]?.text ?? '';
    const r = redlines[d - 1];
    if (d === 0 || !r) {
      out.push({ draft: d, paragraph: p, text, change: 'first' });
      break;
    }
    const from = parent(r, blocksByRevised(r), p);
    out.push({ draft: d, paragraph: p, text, change: from.change, ...(from.change !== 'same' && { block: from.block }) });
    p = from.from;
  }
  return out.reverse();
}

/** Where a paragraph of the latest draft comes from. */
export interface Provenance {
  /** Its index in the latest draft. */
  paragraph: number;
  clause: string | null;
  text: string;
  /** The draft its wording is from: the last one to put it in or change it. */
  since: number;
  /** The draft it first appeared in. */
  origin: number;
  /** Rounds that changed its words (not only its spacing, quotes, number or formatting). */
  edits: number;
}

/** For each paragraph of the latest draft with any words in it, the draft its wording dates from (git blame), edits
 * that changed no words aside (git blame -w). */
export function provenance(docs: DocumentText[], redlines: Redline[]): Provenance[] {
  const latest = docs.at(-1);
  if (!latest) return [];
  // Followed back once per round for all paragraphs together, rather than paragraph by paragraph.
  const maps = redlines.map((r) => ({ r, byRevised: blocksByRevised(r) }));
  const out: Provenance[] = [];
  latest.paragraphs.forEach((para, index) => {
    if (!/[\p{L}\p{N}]/u.test(para.text)) return;
    let p: number | null = index;
    let since = -1;
    let origin = 0;
    let edits = 0;
    for (let d = docs.length - 1; d > 0 && p !== null; d--) {
      const { r, byRevised } = maps[d - 1]!;
      const from = parent(r, byRevised, p);
      // An edit that changed no words (spacing, quotes, its number, formatting) leaves the wording whose it was.
      const wordless = from.change === 'edited' && noiseOf(r.blocks[from.block]!) !== null;
      if ((from.change === 'edited' && !wordless) || from.change === 'added') {
        if (since === -1) since = d;
        if (from.change === 'edited') edits++;
      }
      if (from.from === null) origin = d;
      p = from.from;
    }
    out.push({ paragraph: index, clause: clauseOf(para.text), text: para.text, since: since === -1 ? origin : since, origin, edits });
  });
  return out;
}

/** A round in which the words searched for came in or went out of a paragraph. */
export interface SearchHit {
  /** The round: the change from draft `round` to draft `round + 1`. */
  round: number;
  kind: 'added' | 'removed';
  /** Its block in `redlines[round]`. */
  block: number;
  /** The paragraph's index: in draft `round + 1` for words put in, in draft `round` for words taken out. */
  paragraph: number;
  clause: string | null;
  /** The words found, with a little of the text either side. */
  before: string;
  match: string;
  after: string;
}

export interface SearchResult {
  /** How many times the words are in each draft. */
  counts: number[];
  /** The rounds where they came in or went out, in order. */
  hits: SearchHit[];
}

/** Every place in the history where some words were put in or taken out (git log -S). Case, quotes and spacing are
 * ignored: "consequential  loss" finds “Consequential Loss”. A moved paragraph doesn't count. */
export function searchHistory(docs: DocumentText[], redlines: Redline[], query: string): SearchResult {
  const q = evenQuotes(query).trim();
  if (!/[\p{L}\p{N}]/u.test(q)) return { counts: docs.map(() => 0), hits: [] };
  const pattern = new RegExp(q.split(/\s+/).map(escape).join('\\s+'), 'giu');
  const find = (text: string) => [...evenQuotes(text).matchAll(pattern)];
  const counts = docs.map((d) => d.paragraphs.reduce((n, p) => n + find(p.text).length, 0));
  const hits: SearchHit[] = [];
  redlines.forEach((r, round) => {
    r.blocks.forEach((b, block) => {
      if (b.kind === 'equal' || (b.kind === 'insert' && b.movedFrom !== undefined) || (b.kind === 'delete' && b.movedTo !== undefined)) return;
      const was = sideText(b, 'original');
      const now = sideText(b, 'revised');
      const before = find(was);
      const after = find(now);
      if (after.length === before.length) return;
      const kind = after.length > before.length ? 'added' : 'removed';
      const text = kind === 'added' ? now : was;
      // The first match the other side hasn't got at the same count: put in after the ones that stayed, roughly.
      const m = (kind === 'added' ? after : before)[Math.min(before.length, after.length)]!;
      const paragraph = kind === 'added' ? (b as { revisedIndex: number }).revisedIndex : (b as { originalIndex: number }).originalIndex;
      hits.push({ round, kind, block, paragraph, clause: clauseOf(text), ...excerpt(text, m.index, m[0].length) });
    });
  });
  return { counts, hits };
}

/** A block's text in one draft: the original (with its deletions) or the revised (with its insertions). */
function sideText(b: Block, side: 'original' | 'revised'): string {
  switch (b.kind) {
    case 'equal':
      return b.text;
    case 'insert':
      return side === 'revised' ? b.text : '';
    case 'delete':
      return side === 'original' ? b.text : '';
    case 'modify':
      return b.segments.filter((s) => s.kind !== (side === 'original' ? 'insert' : 'delete')).map((s) => s.text).join('');
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Text around [start, start + length): up to about 60 characters either side, cut at a word, "…" where it was cut. */
function excerpt(text: string, start: number, length: number): { before: string; match: string; after: string } {
  const SPAN = 60;
  let before = text.slice(Math.max(0, start - SPAN), start);
  if (start > SPAN) before = `…${before.replace(/^\S*\s+/, '')}`;
  let after = text.slice(start + length, start + length + SPAN);
  if (start + length + SPAN < text.length) after = `${after.replace(/\s+\S*$/, '')}…`;
  return { before: before.replace(/\s+/g, ' '), match: text.slice(start, start + length), after: after.replace(/\s+/g, ' ') };
}

/** A change that undoes, in whole or in part, a change an earlier round made to the same paragraph. */
export interface Reopened {
  /** The round that undoes it: the change from draft `round` to draft `round + 1`. */
  round: number;
  /** Its block in `redlines[round]`. */
  block: number;
  /** The paragraph's index: in draft `round + 1`, or in draft `round` for a paragraph taken out. */
  paragraph: number;
  clause: string | null;
  /** The earlier round whose change it undoes. */
  undoes: number;
  /** Words put back that the earlier round took out; empty if none. */
  restored: string;
  /** Words taken out that the earlier round put in; empty if none. */
  removed: string;
  /** The earlier change stood through at least one round in between: the other side had let it be, so the point
   * looked settled. Otherwise it is an answer to the round just before. */
  settled: boolean;
}

/**
 * Changes that put back words an earlier round took out, or take out words an earlier round put in: in an edited
 * paragraph, a whole paragraph put back after being taken out, or one taken out after being put in. For each such
 * change, the latest earlier round it undoes.
 */
export function reopenedPoints(docs: DocumentText[], redlines: Redline[]): Reopened[] {
  const maps = redlines.map(blocksByRevised);
  const out: Reopened[] = [];
  const clauseIn = (draft: number, p: number) => clauseOf(docs[draft]?.paragraphs[p]?.text ?? '');
  // Whole paragraphs taken out in each round (moves aside), by their words.
  const removedIn = redlines.map(
    (r) => new Set(r.blocks.flatMap((b) => (b.kind === 'delete' && b.movedTo === undefined ? [plain(b.text)] : []))),
  );

  redlines.forEach((r, k) => {
    if (k === 0) return;
    r.blocks.forEach((b, block) => {
      if (b.kind === 'insert' && b.movedFrom === undefined) {
        // A paragraph put back: taken out whole in an earlier round.
        const key = plain(b.text);
        for (let j = k - 1; j >= 0; j--) {
          if (!key || !removedIn[j]!.has(key)) continue;
          out.push({ round: k, block, paragraph: b.revisedIndex, clause: clauseOf(b.text), undoes: j, restored: clip(b.text), removed: '', settled: k - j >= 2 });
          break;
        }
        return;
      }
      if (b.kind !== 'modify' && !(b.kind === 'delete' && b.movedTo === undefined)) return;
      // The paragraph as it was in draft k, followed back through the earlier rounds.
      let p: number | null = b.originalIndex;
      for (let j = k - 1; j >= 0 && p !== null; j--) {
        const from = parent(redlines[j]!, maps[j]!, p);
        const earlier = redlines[j]!.blocks[from.block]!;
        let found: { restored: string; removed: string } | null = null;
        if (b.kind === 'delete' && from.change === 'added') found = { restored: '', removed: clip(b.text) };
        else if (b.kind === 'modify' && earlier.kind === 'modify') found = undoing(pieces(b.segments), pieces(earlier.segments));
        if (found) {
          const paragraph = b.kind === 'modify' ? b.revisedIndex : b.originalIndex;
          out.push({ round: k, block, paragraph, clause: clauseIn(b.kind === 'modify' ? k + 1 : k, paragraph), undoes: j, ...found, settled: k - j >= 2 });
          break;
        }
        p = from.from;
      }
    });
  });
  return out;
}

/** An edited paragraph's changes, each a run of changed text with nothing but spaces and punctuation between. */
function pieces(segments: Segment[]): { removed: string; added: string }[] {
  const out: { removed: string; added: string }[] = [];
  let cur: { removed: string; added: string } | null = null;
  let before = '';
  for (const s of segments) {
    if (s.kind === 'equal') {
      if (cur && /[\p{L}\p{N}]/u.test(s.text)) {
        // Punctuation stuck to the change comes along: "thirty (30)", not "thirty (30".
        const stuck = s.text.match(/^[^\s\p{L}\p{N}]+/u)?.[0] ?? '';
        out.push({ removed: cur.removed + stuck, added: cur.added + stuck });
        cur = null;
      } else if (cur) {
        cur.removed += s.text;
        cur.added += s.text;
      }
      before = s.text;
      continue;
    }
    if (!cur) {
      const stuck = before.match(/[^\s\p{L}\p{N}]+$/u)?.[0] ?? '';
      cur = { removed: stuck, added: stuck };
    }
    if (s.kind === 'delete') cur.removed += s.text;
    else cur.added += s.text;
  }
  if (cur) out.push(cur);
  return out;
}

/** Whether a round's changes undo an earlier round's: words put back that it took out, or taken out that it put in. */
function undoing(now: { removed: string; added: string }[], then: { removed: string; added: string }[]): { restored: string; removed: string } | null {
  for (const n of now) {
    for (const t of then) {
      const restored = !!plain(n.added) && plain(n.added) === plain(t.removed);
      const removed = !!plain(n.removed) && plain(n.removed) === plain(t.added);
      if (restored || removed) return { restored: restored ? clip(n.added) : '', removed: removed ? clip(n.removed) : '' };
    }
  }
  return null;
}

/** Words to match by: quotes, case and spacing evened out, punctuation at the ends dropped. Empty for text too short
 * to tell anything by (under three letters or digits: "a", "(", "of"). */
function plain(text: string): string {
  const t = evenQuotes(text).toLowerCase().replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  return (t.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 3 ? t : '';
}

/** Trimmed, spacing evened, cut at about 80 characters at a word. */
function clip(text: string, max = 80): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).trimEnd()}…`;
}
