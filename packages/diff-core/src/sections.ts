// A redline's changes gathered by section of the document, with how many words each put in and took out: for a list
// that shows at a glance where the changes are and how big.

import type { Block, Redline } from './index.ts';
import { clauseOf, clip, summarizeChanges, wordChanges, type ChangeSummary, type SummaryOptions } from './summary.ts';
import { countWords } from './text.ts';

/** A change, with its words counted. A moved paragraph and a change of formatting count none: their words aren't new. */
export interface SectionChange extends ChangeSummary {
  wordsAdded: number;
  wordsRemoved: number;
  /** Every edit in the paragraph, in order (`removed` and `added` are only the first). One for a whole paragraph. */
  edits: { removed: string; added: string }[];
}

export interface ChangeSection {
  /** The clause's number and heading ("2. Term"), or null for a paragraph outside any clause. */
  clause: string | null;
  /** Its changes, in document order; at least one. */
  changes: SectionChange[];
}

/** "(a) …", "(iv) …", "b) …", "3.2 …", "• …": a paragraph that reads as part of the clause above it. */
const SUBPARAGRAPH = /^\s*(?:\([\p{L}\d]{1,5}\)|[\p{L}\d]{1,3}\)|\d+(?:\.\d+)+\.?\s|[•▪◦–—-]\s)/u;

/** The words a block puts in and takes out, as `Redline.stats` counts them. */
function blockWords(block: Block): { added: number; removed: number } {
  const n = { added: 0, removed: 0 };
  if (block.kind === 'insert' && block.movedFrom === undefined) n.added = countWords(block.text);
  if (block.kind === 'delete' && block.movedTo === undefined) n.removed = countWords(block.text);
  if (block.kind === 'modify') {
    for (const s of block.segments) {
      if (s.kind === 'insert') n.added += countWords(s.text);
      else if (s.kind === 'delete') n.removed += countWords(s.text);
    }
  }
  return n;
}

/**
 * The sections that changed, in document order. A paragraph with no heading of its own belongs to the clause above it
 * when it is lettered, numbered or bulleted under it, or when another clause follows; after the last clause, plain
 * paragraphs (a signature block, a schedule) stand alone, as do those before the first.
 */
export function changesBySection(redline: Redline, options: SummaryOptions = {}): ChangeSection[] {
  const { blocks } = redline;
  const max = options.maxLength ?? 60;
  const texts = blocks.map((b) => (b.kind === 'modify' ? b.segments.filter((s) => s.kind !== 'delete').map((s) => s.text).join('') : b.text));
  const headings = texts.map(clauseOf);
  const lastHeading = headings.findLastIndex((h) => h !== null);
  const changes = new Map(summarizeChanges(redline, options).map((s) => [s.block, s]));

  const out: ChangeSection[] = [];
  let clause: string | null = null;
  // The section being filled, for the clause being walked through; none until something in it changes.
  let open: ChangeSection | null = null;
  blocks.forEach((block, i) => {
    const heading = headings[i] ?? null;
    if (heading !== null && heading !== clause) {
      clause = heading;
      open = null;
    }
    const change = changes.get(i);
    if (!change) return;
    const { added, removed } = blockWords(block);
    const edits =
      block.kind === 'modify'
        ? wordChanges(block.segments).map((e) => ({ removed: clip(e.removed, max), added: clip(e.added, max) }))
        : [{ removed: change.removed, added: change.added }];
    const counted: SectionChange = { ...change, wordsAdded: added, wordsRemoved: removed, edits };
    const inside = clause !== null && (heading !== null || i < lastHeading || SUBPARAGRAPH.test(texts[i]!));
    if (!inside) out.push({ clause: null, changes: [counted] });
    else if (open) open.changes.push(counted);
    else out.push((open = { clause, changes: [counted] }));
  });
  return out;
}
