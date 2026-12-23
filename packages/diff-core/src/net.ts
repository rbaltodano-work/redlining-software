// A clause at the start and now: what the first draft said and what the latest says in its place, whatever happened in
// the rounds between. Each edit comes with a few of the words either side of it, so it can be read on its own.

import { paragraphHistory } from './history.ts';
import { diffWords, type DocumentText, type Redline, type Segment } from './index.ts';
import type { LedgerRow } from './ledger.ts';
import { clauseHeading, clip } from './summary.ts';
import { countWords, evenQuotes } from './text.ts';

/** Some words, and whether they are what changed or only what is around it. */
export interface NetPart {
  text: string;
  changed: boolean;
}

/** One place in a clause: how it read in the first draft, and how it reads now. */
export interface NetEdit {
  first: NetPart[];
  now: NetPart[];
}

export interface NetChange {
  /** `changed`: it reads differently now. `added`: it wasn't in the first draft. `removed`: it was, and has gone.
   * `same`: changed along the way, and back to the words it started with. `moved`: only moved, its words the same all
   * along. `passing`: put in after the first draft and taken out again. */
  state: 'changed' | 'added' | 'removed' | 'same' | 'moved' | 'passing';
  /** For `changed`, each place in document order. For the others, one: the clause itself, cut to an excerpt, on the
   * side it is on (both sides for `same` and `moved`; the first for `passing`). */
  edits: NetEdit[];
}

/** Words shown before and after an edit. */
const BEFORE = 6;
const AFTER = 5;
/** Edits with no more than this many unchanged words between them read as one. */
const TOGETHER = 9;
/** The longest run of changed words shown whole, and the longest excerpt of a clause, in characters. */
const EXCERPT = 220;
/** With less than this share of its words kept, a clause is shown as rewritten, not as edits. */
const KEPT = 0.25;

const squash = (t: string) => t.replace(/\s+/g, ' ').trim();
const words = (t: string) => (evenQuotes(t).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(' ');
const NUMBER = /^\s*(?:\d+[A-Za-z]?(?:\.\d+)*\.?)\s+/;

/** A clause's text without its heading, which names it already. */
const bodyOf = (text: string) => squash(text.slice(clauseHeading(text)?.length ?? 0)) || squash(text);
const titleOf = (text: string) => words((clauseHeading(text)?.label ?? '').replace(NUMBER, ''));

/** The first draft's wording of a clause and the latest draft's, and what became of it between them. */
export function sinceFirst(docs: DocumentText[], redlines: Redline[], row: LedgerRow): NetChange {
  const gone = row.paragraph === null;
  const last = gone ? row.cells.findLastIndex((c) => c?.state === 'removed') - 1 : docs.length - 1;
  const versions = paragraphHistory(docs, redlines, gone ? row.number - 1 : row.paragraph!, last);
  const origin = versions[0];
  const now = versions.at(-1)?.text ?? '';
  // One put in after the first draft may be the same words put back.
  const back = origin?.change === 'added' ? docs[0]?.paragraphs.find((p) => words(p.text) === words(origin.text))?.text : undefined;
  const first = origin?.change === 'first' ? origin.text : back;

  const whole = (text: string): NetPart[] => [{ text: clip(bodyOf(text), EXCERPT), changed: true }];
  if (gone) return first === undefined ? { state: 'passing', edits: [{ first: [], now: whole(now) }] } : { state: 'removed', edits: [{ first: whole(first), now: [] }] };
  if (first === undefined) return { state: 'added', edits: [{ first: [], now: whole(now) }] };
  const renamed = titleOf(first) !== titleOf(now);
  if (!renamed && words(bodyOf(first)) === words(bodyOf(now))) {
    const moved = row.cells.every((c) => !c || c.state === 'moved');
    const quiet = [{ text: clip(bodyOf(now), EXCERPT), changed: false }];
    return { state: moved ? 'moved' : 'same', edits: [{ first: quiet, now: quiet }] };
  }
  const text = (t: string) => (renamed ? squash(t.replace(NUMBER, '')) : bodyOf(t));
  return { state: 'changed', edits: editsBetween(text(first), text(now)) };
}

/** The places where two wordings of a clause differ. */
export function editsBetween(first: string, now: string): NetEdit[] {
  const segments = joined(diffWords(first, now));
  if (!segments.some((s) => s.kind !== 'equal')) return [];
  const kept = segments.reduce((n, s) => (s.kind === 'equal' ? n + countWords(s.text) : n), 0);
  if (kept < KEPT * Math.max(countWords(first), countWords(now))) {
    return [{ first: [{ text: clip(first, EXCERPT), changed: true }], now: [{ text: clip(now, EXCERPT), changed: true }] }];
  }

  const edits: NetEdit[] = [];
  let edit: NetEdit | null = null;
  segments.forEach((s, i) => {
    if (s.kind === 'delete' || s.kind === 'insert') {
      if (!edit) {
        const before = segments[i - 1]?.text ?? '';
        const lead = lastWords(before, BEFORE);
        edit = { first: lead ? [{ text: lead, changed: false }] : [], now: lead ? [{ text: lead, changed: false }] : [] };
        edits.push(edit);
      }
      const text = s.text.length > EXCERPT ? `${clip(s.text, EXCERPT)} ` : s.text;
      // Marks alone are only what was between the words that changed on the other side.
      (s.kind === 'delete' ? edit.first : edit.now).push({ text, changed: /[\p{L}\p{N}]/u.test(text) });
      return;
    }
    if (!edit) return;
    const onward = i < segments.length - 1 && countWords(s.text) <= TOGETHER;
    const text = onward ? s.text : firstWords(s.text, AFTER);
    edit.first.push({ text, changed: false });
    edit.now.push({ text, changed: false });
    if (!onward) edit = null;
  });
  return edits;
}

/** An edit's two sides as one run: the words around it once, and at each change the words taken out, then those put in.
 * Where only marks changed, they are as they are now. */
export function inOneRun({ first, now }: NetEdit): Segment[] {
  const out: Segment[] = [];
  let j = 0;
  for (const p of first) {
    if (p.changed) {
      out.push({ kind: 'delete', text: p.text });
      continue;
    }
    // Words around a change are on both sides, the same; without a match these are marks that are gone.
    const at = now.findIndex((n, i) => i >= j && !n.changed && n.text === p.text);
    if (at === -1) continue;
    for (; j < at; j++) out.push({ kind: now[j]!.changed ? 'insert' : 'equal', text: now[j]!.text });
    out.push({ kind: 'equal', text: p.text });
    j++;
  }
  for (; j < now.length; j++) out.push({ kind: now[j]!.changed ? 'insert' : 'equal', text: now[j]!.text });
  return out;
}

/** Punctuation and spaces alone between two changes belong to both, so "(36)" for "(42)" is one change, not three. */
function joined(segments: Segment[]): Segment[] {
  const out: Segment[] = [];
  let del = '';
  let ins = '';
  const flush = () => {
    if (del) out.push({ kind: 'delete', text: del });
    if (ins) out.push({ kind: 'insert', text: ins });
    del = ins = '';
  };
  segments.forEach((s, i) => {
    if (s.kind === 'delete') del += s.text;
    else if (s.kind === 'insert') ins += s.text;
    else if ((del || ins) && i < segments.length - 1 && !/[\p{L}\p{N}]/u.test(s.text)) {
      del += s.text;
      ins += s.text;
    } else {
      flush();
      const last = out.at(-1);
      if (last?.kind === 'equal') last.text += s.text;
      else out.push({ kind: 'equal', text: s.text });
    }
  });
  flush();
  // A figure keeps its sign and its brackets: "$4,500", "1.5%", "(36)", not "4,500" after a "$" that didn't change.
  const open = (t: string) => t.lastIndexOf('(') > t.lastIndexOf(')');
  out.forEach((was, i) => {
    const now = out[i + 1];
    if (was.kind !== 'delete' || now?.kind !== 'insert') return;
    const before = out[i - 1];
    const after = out[i + 2];
    const sign = /[$£€]$/.exec(before?.text ?? '')?.[0];
    if (sign && before) {
      before.text = before.text.slice(0, -1);
      was.text = sign + was.text;
      now.text = sign + now.text;
    }
    const mark = after?.text[0];
    if (after && (mark === '%' || (mark === ')' && open(was.text) && open(now.text)))) {
      after.text = after.text.slice(1);
      was.text += mark;
      now.text += mark;
    }
  });
  return out.filter((s) => s.text !== '');
}

/** The end of a stretch of text, "…" before it if it was cut. */
function lastWords(text: string, n: number): string {
  const parts = text.match(/\S+\s*/g) ?? [];
  return parts.length <= n + 1 ? text : `… ${parts.slice(-n).join('')}`;
}

/** The start of a stretch of text, "…" after it if it was cut. */
function firstWords(text: string, n: number): string {
  const lead = /^\s*/.exec(text)![0];
  const parts = text.match(/\S+\s*/g) ?? [];
  return parts.length <= n + 1 ? text : `${lead}${parts.slice(0, n).join('').trimEnd()} …`;
}
