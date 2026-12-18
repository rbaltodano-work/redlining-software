// Triage: a round's changes put in the order worth sorting them in, each with what makes it matter. A change that
// touches a defined term reaches every clause that uses it; money, time, risk and a "shall" turned "may" are what a
// reviewer reads for first. Edits that change no words are set apart, to be passed in one go.
//
// Signals are found in the words alone (no understanding of the clause): they say where to look, not what it means.

import type { Block, DocumentText, Redline } from './index.ts';
import { clauseOf, summarizeChanges, type ChangeSummary } from './summary.ts';
import { evenQuotes } from './text.ts';

/** What makes a change worth a closer look. */
export type Signal =
  /** A defined term's definition put in, changed or taken out; `uses`: paragraphs of the later draft using it elsewhere. */
  | { kind: 'definition'; term: string; change: 'added' | 'changed' | 'removed'; uses: number }
  /** A defined term the change brings into the clause, and where it is defined (its clause, or null). */
  | { kind: 'term'; term: string; definedIn: string | null }
  /** An amount of money or a rate changed, put in or taken out. */
  | { kind: 'money' }
  /** A period, deadline or date changed, put in or taken out. */
  | { kind: 'time' }
  /** Words about liability, indemnity, insurance, default, termination and the like. */
  | { kind: 'risk' }
  /** An obligation loosened or tightened: "shall" became "may", or the other way. */
  | { kind: 'modal'; from: string; to: string };

export interface TriageItem {
  summary: ChangeSummary;
  signals: Signal[];
  /** Higher is worth sorting sooner. */
  weight: number;
}

export interface TriagePlan {
  /** Changes of words, the weightiest first (document order between equals). */
  items: TriageItem[];
  /** Edits that changed no words (spacing, quotes, capitals, a clause number, formatting), in document order. */
  quiet: ChangeSummary[];
}

const WEIGHT = { base: 10, whole: 15, moved: -5, removedDefinition: 100, changedDefinition: 80, addedDefinition: 40, modal: 60, risk: 50, money: 45, time: 40, term: 20 };

/** The order to sort a round's changes in, and what each touches. */
export function triageChanges(redline: Redline, revised: DocumentText): TriagePlan {
  const summaries = summarizeChanges(redline);
  const revisedTexts = revised.paragraphs.map((p) => p.text);
  const defined = definedTerms(revisedTexts);
  // A term in a third or more of the paragraphs ("Agreement", the parties) is the draft's furniture: bringing it in
  // says nothing.
  const common = new Set([...defined].filter(([t, at]) => usesOf(t, revisedTexts, at) >= Math.max(3, revisedTexts.length / 3)).map(([t]) => t));

  const items: TriageItem[] = [];
  const quiet: ChangeSummary[] = [];
  for (const summary of summaries) {
    if (summary.noise) {
      quiet.push(summary);
      continue;
    }
    const block = redline.blocks[summary.block]!;
    const signals = summary.moved ? [] : signalsOf(block, defined, revisedTexts, common);
    items.push({ summary, signals, weight: weigh(summary, signals) });
  }
  items.sort((a, b) => b.weight - a.weight || a.summary.block - b.summary.block);
  return { items, quiet };
}

function weigh(summary: ChangeSummary, signals: Signal[]): number {
  let w = WEIGHT.base + (summary.moved ? WEIGHT.moved : summary.kind === 'modify' ? 0 : WEIGHT.whole);
  for (const s of signals) {
    if (s.kind === 'definition') w += (s.change === 'removed' ? WEIGHT.removedDefinition : s.change === 'changed' ? WEIGHT.changedDefinition : WEIGHT.addedDefinition) + Math.min(s.uses, 20);
    else w += WEIGHT[s.kind];
  }
  return w;
}

/** A block's text in the earlier draft and the later one (empty where it has none). */
function sides(block: Block): { before: string; after: string } {
  switch (block.kind) {
    case 'modify':
      return {
        before: block.segments.filter((s) => s.kind !== 'insert').map((s) => s.text).join(''),
        after: block.segments.filter((s) => s.kind !== 'delete').map((s) => s.text).join(''),
      };
    case 'insert':
      return { before: '', after: block.text };
    case 'delete':
      return { before: block.text, after: '' };
    case 'equal':
      return { before: block.text, after: block.text };
  }
}

/** The words a block changed: an edit's inserted and deleted stretches, or the whole of an added or removed paragraph. */
function changedWords(block: Block): string {
  if (block.kind === 'modify') return block.segments.filter((s) => s.kind !== 'equal').map((s) => s.text).join(' ');
  return block.kind === 'equal' ? '' : block.text;
}

function signalsOf(block: Block, defined: Map<string, number>, revised: string[], common: Set<string>): Signal[] {
  const { before, after } = sides(block);
  const out: Signal[] = [];
  const at = block.kind === 'insert' || block.kind === 'modify' ? block.revisedIndex : -1;

  // Definitions put in, changed or taken out here.
  const was = definitionsIn(before);
  const now = definitionsIn(after);
  for (const [term, meaning] of now) {
    const old = was.get(term);
    if (old === undefined) out.push({ kind: 'definition', term, change: 'added', uses: usesOf(term, revised, at) });
    else if (squash(old) !== squash(meaning)) out.push({ kind: 'definition', term, change: 'changed', uses: usesOf(term, revised, at) });
  }
  for (const term of was.keys()) {
    // Taken out here, but defined somewhere else in the later draft (moved to another clause): not a loss.
    if (!now.has(term) && !(defined.has(term) && defined.get(term) !== at)) out.push({ kind: 'definition', term, change: 'removed', uses: usesOf(term, revised, at) });
  }
  const definedHere = new Set([...was.keys(), ...now.keys()]);

  // Defined terms the change brings in: used more often after than before, and not everywhere already.
  for (const [term, where] of defined) {
    if (definedHere.has(term) || common.has(term)) continue;
    if (countOf(term, after) > countOf(term, before)) out.push({ kind: 'term', term, definedIn: clauseOf(revised[where] ?? '') });
  }

  const changed = changedWords(block);
  if (differs(MONEY, before, after)) out.push({ kind: 'money' });
  if (differs(TIME, before, after)) out.push({ kind: 'time' });
  if (RISK.test(changed) || (block.kind !== 'modify' && RISK.test(clauseOf(after || before) ?? ''))) out.push({ kind: 'risk' });
  const modal = modalShift(before, after);
  if (modal) out.push({ kind: 'modal', ...modal });
  return out;
}

// ------------------------------------------------------------------ defined terms

const Q_OPEN = '["“]';
const Q_CLOSE = '["”]';
const TERM = `([A-Z][\\p{L}\\p{N}'’\\-]*(?:\\s+(?:of|and|the|[A-Z][\\p{L}\\p{N}'’\\-]*))*)`;
/** “Term” means … · “Term” shall mean … · “Term” has the meaning … · “Term” includes … */
const MEANS = new RegExp(`${Q_OPEN}${TERM}${Q_CLOSE}\\s+(?:means|shall\\s+mean|has\\s+the\\s+meaning|includes|refers\\s+to)\\b`, 'gu');
/** (the “Term”) · (“Term”) · (each a “Term”) · (together, the “Terms”) */
const PAREN = new RegExp(`\\((?:the\\s+|each\\s+(?:a|an)\\s+|together,?\\s+the\\s+|collectively,?\\s+the\\s+)?${Q_OPEN}${TERM}${Q_CLOSE}\\)`, 'gu');

/** The terms a paragraph defines, each with the words that define it (to its next definition or the paragraph's end). */
export function definitionsIn(text: string): Map<string, string> {
  const found: { term: string; start: number }[] = [];
  for (const m of text.matchAll(MEANS)) found.push({ term: m[1]!, start: m.index! });
  const out = new Map<string, string>();
  found.sort((a, b) => a.start - b.start);
  found.forEach((f, i) => out.set(f.term, text.slice(f.start, found[i + 1]?.start ?? text.length)));
  // A term defined in brackets is defined by the words just before them, back to the start of the sentence, the
  // brackets before, or a comma, "and" or "between": "Northwind LLC, a Delaware company (“Lessor”)" defines Lessor
  // as "a Delaware company", so a date elsewhere in the sentence doesn't change what it means.
  for (const m of text.matchAll(PAREN)) {
    if (out.has(m[1]!)) continue;
    const at = m.index!;
    const from = Math.max(text.lastIndexOf('. ', at) + 1, text.lastIndexOf(')', at) + 1, at - 80, 0);
    const lead = text.slice(from, at);
    const cut = [...lead.matchAll(/,|;|\bbetween\b|\band\b/g)].at(-1);
    out.set(m[1]!, (cut ? lead.slice(cut.index! + cut[0].length) : lead).trim() + ' ' + m[0]);
  }
  return out;
}

/** Every term the draft defines, and the paragraph (index) that defines it, the first if more than one does. */
export function definedTerms(paragraphs: string[]): Map<string, number> {
  const out = new Map<string, number>();
  paragraphs.forEach((p, i) => {
    for (const term of definitionsIn(p).keys()) if (!out.has(term)) out.set(term, i);
  });
  return out;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termPattern = (term: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(term)}(?:s|'s|’s)?(?![\\p{L}\\p{N}])`, 'gu');

function countOf(term: string, text: string): number {
  return [...text.matchAll(termPattern(term))].length;
}

/** Paragraphs other than `except` (an index; -1 for none) that use the term. */
function usesOf(term: string, paragraphs: string[], except: number): number {
  const p = termPattern(term);
  return paragraphs.filter((t, i) => i !== except && (p.lastIndex = 0, p.test(t))).length;
}

const squash = (s: string) => evenQuotes(s).replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------ money, time, risk, obligations

const NUMBER_WORD = '(?:\\d[\\d,.]*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|forty-five|fifty|sixty|ninety|hundred|[a-z]+-[a-z]+)';
export const MONEY = new RegExp(`[$£€]\\s?\\d[\\d,]*(?:\\.\\d+)?|\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:%|per\\s?cent|percent|dollars|USD|EUR|GBP)`, 'gi');
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
export const TIME = new RegExp(
  `\\b${NUMBER_WORD}(?:\\s*\\(\\d+\\))?\\s+(?:business\\s+|calendar\\s+|working\\s+)?(?:days?|weeks?|months?|years?|hours?)\\b` +
    `|\\b(?:first|second|third|fourth|fifth|last|tenth|fifteenth)\\s+(?:business\\s+|calendar\\s+|working\\s+)?(?:day|week|month)\\b` +
    `|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})(?:\\s+\\d{4})?\\b|\\b(?:${MONTHS})\\s+\\d{1,2}(?:,\\s*\\d{4})?\\b`,
  'gi',
);
const RISK = /\b(?:indemn\w*|liab\w*|insur\w*|warrant\w*|terminat\w*|default\w*|damages?|negligen\w*|penalt\w*|forfeit\w*|consequential|exclusive\w*|jurisdiction|governing law|confidential\w*|guarant\w*|lien\w*|security interest|breach\w*)\b/i;

/** Whether the two texts hold different amounts of the pattern (as lists: "$4,500" for "$4,200" differs). */
function differs(pattern: RegExp, before: string, after: string): boolean {
  const list = (t: string) => [...evenQuotes(t).matchAll(pattern)].map((m) => m[0].toLowerCase().replace(/\s+/g, ' ')).sort().join('|');
  return list(before) !== list(after);
}

const MODALS = /\b(shall not|must not|may not|shall|must|will|may|is entitled to|is required to)\b/gi;
const STRICT = new Set(['shall', 'must', 'will', 'is required to']);
const LOOSE = new Set(['may', 'is entitled to']);
const BARRED = new Set(['shall not', 'must not', 'may not']);
const strength = (m: string) => (STRICT.has(m) ? 'strict' : LOOSE.has(m) ? 'loose' : BARRED.has(m) ? 'barred' : null);

/** An obligation loosened or tightened: the first modal verb whose strength differs between the two texts. Only for
 * an edited paragraph; one added or removed whole has nothing to compare with. */
function modalShift(before: string, after: string): { from: string; to: string } | null {
  if (!before || !after) return null;
  const a = [...before.matchAll(MODALS)].map((m) => m[1]!.toLowerCase());
  const b = [...after.matchAll(MODALS)].map((m) => m[1]!.toLowerCase());
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (strength(a[i]!) !== strength(b[i]!)) return { from: a[i]!, to: b[i]! };
  }
  return null;
}
