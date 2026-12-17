// What the Shelf, the Table and the Desk's strip share about a project's drafts: each round (a draft against the one
// before it) and where its changes lie down the two drafts, for the ribbons drawn between their pages.
import { compareDocuments, type Block, type DocumentText, type Redline } from '@redline/diff-core';
import { changeCount, type Project, type ProjectDraft, type Run } from '../../model.ts';

// A comparison of two drafts' texts, worked out once: the strip and the Table ask for the same rounds on every render.
const cache = new WeakMap<DocumentText, WeakMap<DocumentText, Redline>>();

export function redlineOf(a: DocumentText, b: DocumentText): Redline {
  let row = cache.get(a);
  if (!row) cache.set(a, (row = new WeakMap()));
  let hit = row.get(b);
  if (!hit) row.set(b, (hit = compareDocuments(a, b)));
  return hit;
}

export interface Round {
  a: ProjectDraft;
  b: ProjectDraft;
  redline: Redline;
  /** Changes of this round not yet opened in Compare; all of them when it has never been opened. */
  unseen: number;
}

/** Each draft against the one before it: the comparison already opened, or worked out here. */
export function roundsOf(project: Project, runs: Run[]): Round[] {
  return project.drafts.slice(1).map((b, i) => {
    const a = project.drafts[i]!;
    const run = runs.find((r) => r.originalId === a.id && r.revisedId === b.id);
    const redline = run?.redline ?? redlineOf(a.doc, b.doc);
    const total = changeCount(redline);
    return { a, b, redline, unseen: Math.max(0, total - (run?.seen.length ?? 0)) };
  });
}

export type BandKind = 'modify' | 'insert' | 'delete' | 'moved';

/** One change as a band between two drafts' edges: where it starts and ends down each, from 0 (top) to 1 (foot). */
export interface Band {
  block: number;
  kind: BandKind;
  /** Down the earlier draft. An insertion is a point there: the band opens from it. */
  l0: number;
  l1: number;
  /** Down the later draft. A removal closes to a point. */
  r0: number;
  r1: number;
}

const sideLength = (b: Block, side: 'original' | 'revised'): number => {
  if (b.kind === 'modify') {
    const skip = side === 'original' ? 'insert' : 'delete';
    return b.segments.reduce((n, s) => (s.kind === skip ? n : n + s.text.length), 1);
  }
  if (b.kind === 'equal') return b.text.length + 1;
  if (b.kind === 'insert') return side === 'revised' ? b.text.length + 1 : 0;
  return side === 'original' ? b.text.length + 1 : 0;
};

/**
 * A redline's changes as bands. Each draft's edge stands for the whole draft, top to bottom, by its length in
 * characters, so a band shows where in the document a change is and how much text it touches. A paragraph that moved
 * is one band from where it was to where it went.
 */
export function bandsOf(redline: Redline): Band[] {
  const { blocks } = redline;
  const totalL = blocks.reduce((n, b) => n + sideLength(b, 'original'), 0) || 1;
  const totalR = blocks.reduce((n, b) => n + sideLength(b, 'revised'), 0) || 1;
  let l = 0;
  let r = 0;
  const spans = blocks.map((b) => {
    const dl = sideLength(b, 'original');
    const dr = sideLength(b, 'revised');
    const span = { l0: l / totalL, l1: (l + dl) / totalL, r0: r / totalR, r1: (r + dr) / totalR };
    l += dl;
    r += dr;
    return span;
  });
  const bands: Band[] = [];
  blocks.forEach((b, block) => {
    const s = spans[block]!;
    if (b.kind === 'equal') return;
    if (b.kind === 'delete' && b.movedTo !== undefined) return; // drawn by the insertion it became
    if (b.kind === 'insert' && b.movedFrom !== undefined) {
      const from = spans[b.movedFrom];
      if (from) return void bands.push({ block, kind: 'moved', l0: from.l0, l1: from.l1, r0: s.r0, r1: s.r1 });
    }
    bands.push({ block, kind: b.kind, ...s });
  });
  return bands;
}

/** Whole days from one draft's date to another's. */
export const daysBetween = (a: ProjectDraft, b: ProjectDraft) =>
  Math.round((Date.parse(`${b.date.iso}T00:00:00Z`) - Date.parse(`${a.date.iso}T00:00:00Z`)) / 86_400_000);
