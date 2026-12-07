// One-line summaries of a redline's changes, for activity feeds and notifications: which clause changed and the
// first words taken out and put in ("2. Term: thirty-six (36) → forty-eight (48)").

import type { Redline, Segment } from './index.ts';

export interface ChangeSummary {
  kind: 'modify' | 'insert' | 'delete';
  /** Index into `redline.blocks`, to open the change in place. */
  block: number;
  /** Paragraph number (from 1) in the revised draft; in the original draft for a removed paragraph. */
  paragraph: number;
  /** The clause's number and heading as written ("2. Term", "15A. Early termination"), or null if it has none. */
  clause: string | null;
  /** Words taken out: an edit's first changed words, or the start of a removed paragraph. Empty if none. */
  removed: string;
  /** Words put in: an edit's first changed words, or the start of an added paragraph. Empty if none. */
  added: string;
}

export interface SummaryOptions {
  /** Longest excerpt, in characters, before it is cut at a word and ends in “…”. Default 60. */
  maxLength?: number;
}

/** One summary per changed paragraph, in document order. */
export function summarizeChanges(redline: Redline, options: SummaryOptions = {}): ChangeSummary[] {
  const max = options.maxLength ?? 60;
  const out: ChangeSummary[] = [];
  redline.blocks.forEach((block, index) => {
    switch (block.kind) {
      case 'equal':
        return;
      case 'modify': {
        const revisedText = block.segments.filter((s) => s.kind !== 'delete').map((s) => s.text).join('');
        const { removed, added } = firstChange(block.segments);
        out.push({
          kind: 'modify',
          block: index,
          paragraph: block.revisedIndex + 1,
          clause: clauseHeading(revisedText)?.label ?? null,
          removed: clip(removed, max),
          added: clip(added, max),
        });
        return;
      }
      case 'insert':
      case 'delete': {
        const heading = clauseHeading(block.text);
        const body = clip(heading ? block.text.slice(heading.length) : block.text, max);
        out.push({
          kind: block.kind,
          block: index,
          paragraph: (block.kind === 'insert' ? block.revisedIndex : block.originalIndex) + 1,
          clause: heading?.label ?? null,
          removed: block.kind === 'delete' ? body : '',
          added: block.kind === 'insert' ? body : '',
        });
        return;
      }
    }
  });
  return out;
}

const HAS_WORD = /[\p{L}\p{N}]/u;

/**
 * The first change in an edited paragraph. Changes separated only by spaces and punctuation count as one
 * ("thirty-six (36)" → "forty-eight (48)"), and punctuation stuck to it comes along ("$4,500", not "4,500").
 */
function firstChange(segments: Segment[]): { removed: string; added: string } {
  const start = segments.findIndex((s) => s.kind !== 'equal');
  if (start === -1) return { removed: '', added: '' };
  let end = start;
  for (let i = start + 1; i < segments.length; i++) {
    const s = segments[i]!;
    if (s.kind !== 'equal') end = i;
    else if (HAS_WORD.test(s.text)) break; // a word both drafts share ends the change
  }
  const run = segments.slice(start, end + 1);
  let removed = run.filter((s) => s.kind !== 'insert').map((s) => s.text).join('');
  let added = run.filter((s) => s.kind !== 'delete').map((s) => s.text).join('');

  const before = segments[start - 1]?.kind === 'equal' ? segments[start - 1]!.text : '';
  const after = segments[end + 1]?.kind === 'equal' ? segments[end + 1]!.text : '';
  const prefix = before.match(/[^\s\p{L}\p{N}]+$/u)?.[0] ?? '';
  const suffix = (after.match(/^[^\s\p{L}\p{N}]+/u)?.[0] ?? '').replace(/[.,;:]+$/, '');
  if (removed.trim()) removed = prefix + removed + suffix;
  if (added.trim()) added = prefix + added + suffix;

  // A bare number says little ("1 → 15"); take the word after it too ("1 March → 15 March").
  if (/^\d+$/.test(removed.trim()) && /^\d+$/.test(added.trim())) {
    const next = after.match(/^\s*[\p{L}\p{N}]\S*/u)?.[0] ?? '';
    removed += next;
    added += next;
  }
  return { removed, added };
}

// "2. Term." · "15A. Early termination." · "3.1 Payment:" — a clause number, then a short heading starting with a
// capital and ending at the first full stop or colon.
const HEADING = /^\s*(\d+[A-Za-z]?(?:\.\d+)*)\.?\s+(\p{Lu}[^.:]{0,48}?)[.:](?=\s|$)/u;

function clauseHeading(text: string): { label: string; length: number } | null {
  const m = HEADING.exec(text);
  if (!m) return null;
  return { label: m[0].slice(0, -1).trim(), length: m[0].length };
}

/** Collapses whitespace, trims stray separators and cuts long text at a word, ending in “…”. */
function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').replace(/^[\s,;:]+|[\s,;:]+$/g, '');
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:]+$/, '')}…`;
}
