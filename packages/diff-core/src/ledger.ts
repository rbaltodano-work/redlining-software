// The negotiation clause by clause: a row for each paragraph some round changed, a cell for each draft that changed it,
// holding what the draft made it say ("$4,500" · "$4,200" · "$4,350"). A figure (money, a rate, a period, a date) shows
// as itself, any other edit as the most words it changed in one place, and how many more edits there were. The first draft's cell holds what
// those words were before, where that can be told. Edits that change no words are counted, not shown.

import { paragraphHistory, reopenedPoints, type Version } from './history.ts';
import type { DocumentText, Redline } from './index.ts';
import { clauseHeading, clauseOf, clip, noiseOf, wordChanges } from './summary.ts';
import { termsOverTime, type TermTrack } from './terms.ts';
import { evenQuotes } from './text.ts';

export interface LedgerLine {
  /** `words`: what it says now, in place of other words (or a figure). `added`: words put in where there were none.
   * `dropped`: words taken out with nothing in their place. */
  kind: 'words' | 'added' | 'dropped';
  /** Cut to an excerpt, ending in “…” if longer. */
  text: string;
  /** The words (or figure) it took the place of, cut likewise. */
  was?: string;
  /** Still so in the latest draft: no later draft changed it. */
  stands: boolean;
}

export interface LedgerCell {
  /** `first`: the first draft's wording, for comparison. `added`, `removed`, `restored`: the whole paragraph put in,
   * taken out, or put back after being taken out. `moved`: moved, its words unchanged. */
  state: 'first' | 'edited' | 'added' | 'removed' | 'restored' | 'moved';
  /** The change's block in the round into this draft, `redlines[draft - 1]` (none for `first`). */
  block?: number;
  /** What it says; for a whole paragraph, its opening words. */
  lines: LedgerLine[];
  /** Further edits to the paragraph in this draft, not in `lines`. */
  more: number;
  /** The edit undoes an earlier round's: it puts words back as in draft `draft` (`back`), or takes out what draft
   * `draft` had put in, with nothing in its place. `partly`: the draft made other edits to the paragraph too. */
  undoes?: { draft: number; back: boolean; partly: boolean };
}

export interface LedgerRow {
  key: string;
  clause: string | null;
  /** The paragraph's index in the latest draft; null if it was taken out along the way. */
  paragraph: number | null;
  /** The paragraph's number (from 1) in the last draft it is in, to name one with no clause heading. */
  number: number;
  /** A cell per draft; none where the draft left the paragraph alone, or doesn't have it. */
  cells: (LedgerCell | undefined)[];
}

export interface Ledger {
  /** In the latest draft's order, a paragraph taken out where it used to be. */
  rows: LedgerRow[];
  /** Clauses of the latest draft no round changed (paragraphs, if it has no numbered clauses). */
  unchanged: number;
  /** Whether `unchanged` counts numbered clauses. */
  numbered: boolean;
  /** Edits that changed no words: spacing, quotes, capitals, a clause's number, formatting. */
  wordless: number;
}

/** A text's words alone, spaced, so one can be looked for whole in another. */
const words = (t: string) => ` ${(evenQuotes(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')} `;
const has = (text: string, part: string) => words(part).trim() !== '' && words(text).includes(words(part));
/** The longest excerpt, in characters. */
const EXCERPT = 160;
/** How many words a change took out and put in. */
const sizeOf = (c: { removed: string; added: string }) => words(c.removed).trim().split(' ').filter(Boolean).length + words(c.added).trim().split(' ').filter(Boolean).length;
/** How many figures a track has in one draft (terms.ts joins them with " · "). */
const countOf = (value: string) => (value ? value.split(' · ').length : 0);
const CLAUSE_NUMBER = /^\d+[A-Za-z]?(?:\.\d+)*\.?$/;

export function clauseLedger(docs: DocumentText[], redlines: Redline[]): Ledger {
  const latest = docs.at(-1);
  if (!latest || redlines.length === 0) return { rows: [], unchanged: 0, numbered: false, wordless: 0 };

  const tracks = new Map<number, TermTrack[]>();
  for (const t of termsOverTime(docs, redlines)) tracks.set(t.paragraph, [...(tracks.get(t.paragraph) ?? []), t]);
  const undoing = new Map(reopenedPoints(docs, redlines).map((p) => [`${p.round}:${p.block}`, p]));

  /** The changes an edit made, its clause number's aside. */
  const editsOf = (v: Version) => {
    const b = v.change === 'edited' && v.block !== undefined ? redlines[v.draft - 1]?.blocks[v.block] : undefined;
    if (b?.kind !== 'modify' || noiseOf(b)) return [];
    const changes = wordChanges(b.segments);
    const first = changes[0];
    const renumbered = first && clauseOf(v.text) && CLAUSE_NUMBER.test(first.added.trim()) && v.text.trimStart().startsWith(first.added.trim());
    return renumbered ? changes.slice(1) : changes;
  };

  /** The cells of a paragraph followed through `versions`; `text` is what it says in the latest draft ('' if gone). */
  const cellsOf = (versions: Version[], figures: TermTrack[], text: string) => {
    const cells: (LedgerCell | undefined)[] = [];
    const origin = versions[0];
    const before = (t: string) => {
      if (origin?.change !== 'first' || !t.trim()) return;
      const cell = (cells[0] ??= { state: 'first', lines: [], more: 0 });
      const line = clip(t, EXCERPT);
      if (!cell.lines.some((l) => l.text === line)) cell.lines.push({ kind: 'words', text: line, stands: false });
    };
    const edits = versions.map(editsOf);

    versions.forEach((v, i) => {
      if (v.change === 'added') {
        const body = clip(v.text.slice(clauseHeading(v.text)?.length ?? 0), EXCERPT) || clip(v.text, EXCERPT);
        cells[v.draft] = { state: 'added', block: v.block, lines: [{ kind: 'words', text: body, stands: has(text, body) }], more: 0 };
      } else if (v.change === 'moved') {
        cells[v.draft] = { state: 'moved', block: v.block, lines: [], more: 0 };
      }
      const changes = edits[i]!;
      if (changes.length === 0) return;

      // The figures this draft changed, or, if it changed none, its longest change.
      const lines: LedgerLine[] = [];
      let left = changes;
      for (const f of figures) {
        const at = f.values.findIndex((x) => x.draft === v.draft);
        const now = f.values[at];
        const was = f.values[at - 1];
        // A figure that came or went with the words around it is told by the words.
        if (now?.block === undefined || !was || countOf(now.value) !== countOf(was.value)) continue;
        const later = f.values.slice(at + 1).some((x) => x.block !== undefined);
        lines.push({ kind: 'words', text: clip(now.value, EXCERPT), was: clip(was.value, EXCERPT), stands: text !== '' && !later });
        before(f.values[0]!.value);
        left = left.filter((c) => !has(now.value, c.added) && !has(was.value, c.removed));
      }
      if (lines.length === 0) {
        const main = changes.reduce((a, b) => (sizeOf(b) > sizeOf(a) ? b : a));
        left = changes.filter((c) => c !== main);
        const added = main.added.trim() !== '';
        const removed = main.removed.trim() !== '';
        const again = edits.slice(i + 1).some((later) => later.some((c) => has(c.removed, main.added)));
        lines.push(
          added
            ? { kind: removed ? 'words' : 'added', text: clip(main.added, EXCERPT), ...(removed && { was: clip(main.removed, EXCERPT) }), stands: has(text, main.added) && !again }
            : { kind: 'dropped', text: clip(main.removed, EXCERPT), stands: text !== '' && !has(text, main.removed) },
        );
        // What it replaced goes in the first draft's cell, if the words had been there since then.
        if (added && removed && versions.slice(0, i).every((x) => has(x.text, main.removed))) before(main.removed);
      }
      const p = undoing.get(`${v.draft - 1}:${v.block}`);
      cells[v.draft] = {
        state: 'edited',
        block: v.block,
        lines,
        more: left.length,
        ...(p && (p.restored || lines.some((l) => l.kind === 'dropped')) && { undoes: { draft: p.restored ? p.undoes : p.undoes + 1, back: p.restored !== '', partly: changes.length > 1 } }),
      };
    });
    return cells;
  };

  // Paragraphs taken out, by their words, so that one put back is a single row.
  const gone = new Map<string, { row: LedgerRow; order: number }>();
  /** A row whose paragraph was put in after the same words had been taken out carries on from where they were. */
  const carryOn = (row: LedgerRow, first: Version | undefined) => {
    if (first?.change !== 'added') return;
    const was = gone.get(words(first.text));
    const cell = row.cells[first.draft];
    if (!was || !cell || was.row.cells.length > first.draft) return;
    was.row.cells.forEach((c, d) => {
      if (c) row.cells[d] ??= { ...c, lines: c.lines.map((l) => ({ ...l, stands: false })) };
    });
    cell.state = 'restored';
    gone.delete(words(first.text));
  };

  redlines.forEach((r, k) =>
    r.blocks.forEach((b, block) => {
      if (b.kind !== 'delete' || b.movedTo !== undefined || words(b.text).trim() === '') return;
      const versions = paragraphHistory(docs, redlines, b.originalIndex, k);
      const row: LedgerRow = { key: `r${k}:${block}`, clause: clauseOf(b.text), paragraph: null, number: b.originalIndex + 1, cells: cellsOf(versions, [], '') };
      carryOn(row, versions[0]);
      const body = clip(b.text.slice(clauseHeading(b.text)?.length ?? 0), EXCERPT);
      row.cells[k + 1] = { state: 'removed', block, lines: [{ kind: 'dropped', text: body, stands: true }], more: 0 };
      gone.set(words(b.text), { row, order: placeOf(redlines, k, b.originalIndex, latest.paragraphs.length) });
    }),
  );

  const placed: { row: LedgerRow; order: number }[] = [];
  latest.paragraphs.forEach((p, i) => {
    if (words(p.text).trim() === '') return;
    const versions = paragraphHistory(docs, redlines, i);
    const row: LedgerRow = { key: `p${i}`, clause: clauseOf(p.text), paragraph: i, number: i + 1, cells: cellsOf(versions, tracks.get(i) ?? [], p.text) };
    carryOn(row, versions[0]);
    if (row.cells.some(Boolean)) placed.push({ row, order: i });
  });
  const changed = new Set(placed.map((p) => p.order));
  placed.push(...gone.values());

  const clauses = latest.paragraphs.flatMap((p, i) => (clauseOf(p.text) ? [i] : []));
  const base = clauses.length > 0 ? clauses : latest.paragraphs.flatMap((p, i) => (words(p.text).trim() ? [i] : []));
  return {
    rows: placed.sort((a, b) => a.order - b.order).map((p) => p.row),
    unchanged: base.filter((i) => !changed.has(i)).length,
    numbered: clauses.length > 0,
    wordless: redlines.reduce((n, r) => n + r.blocks.filter((b) => noiseOf(b) !== null).length, 0),
  };
}

/** Where a paragraph taken out of draft `k` would be in the latest draft: just before the next one after it that is
 * still there. */
function placeOf(redlines: Redline[], k: number, paragraph: number, end: number): number {
  const forward = redlines.slice(k).map((r) => {
    const m = new Map<number, number>();
    for (const b of r.blocks) if (b.kind === 'equal' || b.kind === 'modify') m.set(b.originalIndex, b.revisedIndex);
    return m;
  });
  const last = Math.max(-1, ...(forward[0]?.keys() ?? []));
  for (let p = paragraph + 1; p <= last; p++) {
    let at: number | undefined = p;
    for (const m of forward) at = at === undefined ? undefined : m.get(at);
    if (at !== undefined) return at - 0.5;
  }
  return end;
}

/** How a draft's changes have fared in the drafts since. */
export interface DraftStanding {
  /** The draft's index. */
  draft: number;
  /** Clauses whose words it changed (paragraphs, where there is no clause). A move changes none. */
  changed: number;
  /** Those of them a later draft has changed again, put back or taken out, in the ledger's order; the rest still stand. */
  since: { row: LedgerRow; cell: LedgerCell }[];
}

/** For each draft between the first and the latest, how many of the clauses it changed still read as it left them. A
 * clause is judged by the words its cell shows: a figure, or the draft's longest edit to it. The latest draft has none
 * after it to say, so it is left out. */
export function whatStuck(ledger: Ledger, drafts: number): DraftStanding[] {
  return Array.from({ length: Math.max(0, drafts - 2) }, (_, i) => {
    const draft = i + 1;
    const made = ledger.rows.flatMap((row) => {
      const cell = row.cells[draft];
      return cell && cell.lines.length > 0 ? [{ row, cell }] : [];
    });
    return { draft, changed: made.length, since: made.filter(({ cell }) => !cell.lines.every((l) => l.stands)) };
  });
}
