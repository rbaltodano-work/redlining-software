// The deal's figures over time: each amount of money, rate, period or date in the latest draft that some round
// changed, with what it was in every draft before ("Rent: $4,500 → $4,200 → $4,350"). A paragraph is followed back
// through the rounds as paragraphHistory follows it; its figures are found with the same patterns Triage uses.
//
// The figures in a paragraph are paired by position, the first with the first: when a draft has more or fewer of
// them than another, the paragraph's figures are kept together as one line instead.

import { paragraphHistory } from './history.ts';
import type { DocumentText, Redline } from './index.ts';
import { clauseOf } from './summary.ts';
import { evenQuotes } from './text.ts';
import { MONEY, TIME } from './triage.ts';

/** One figure of a clause in one draft. */
export interface TermValue {
  /** The draft's index (0 for the first). */
  draft: number;
  /** As written ("$4,200", "forty-eight (48) months"); several joined with " · " for a paragraph kept as one line. */
  value: string;
  /** Changed from the draft before: its block in `redlines[draft - 1]`, to open the change. */
  block?: number;
}

/** A figure of the latest draft that has not always been what it is now. */
export interface TermTrack {
  /** The paragraph's index in the latest draft. */
  paragraph: number;
  clause: string | null;
  kind: 'money' | 'time';
  /** A few words before the figure in the latest draft ("pay rent of"), to say which figure it is; empty for a
   * paragraph's figures kept as one line. */
  lead: string;
  /** The figure in each draft the paragraph is in, oldest first. */
  values: TermValue[];
}

const KINDS = [
  { kind: 'money', pattern: MONEY },
  { kind: 'time', pattern: TIME },
] as const;

const same = (s: string) => evenQuotes(s).toLowerCase().replace(/\s+/g, ' ').trim();

/** The figures in the latest draft that some round changed, in document order (money before time within a clause). */
export function termsOverTime(docs: DocumentText[], redlines: Redline[]): TermTrack[] {
  const latest = docs.at(-1);
  if (!latest || redlines.length === 0) return [];
  const out: TermTrack[] = [];
  latest.paragraphs.forEach((para, index) => {
    const versions = paragraphHistory(docs, redlines, index);
    // Nothing to follow in a paragraph no round changed.
    if (versions.every((v) => v.change === 'first' || v.change === 'same')) return;
    for (const { kind, pattern } of KINDS) {
      const found = versions.map((v) => [...v.text.matchAll(pattern)].map((m) => ({ value: m[0].trim(), at: m.index! })));
      const now = found.at(-1)!;
      const counts = new Set(found.map((f) => f.length));
      const valueAt = (i: number, slot: number | null) => (slot === null ? found[i]!.map((f) => f.value).join(' · ') : found[i]![slot]!.value);
      const track = (slot: number | null): TermValue[] => {
        const values: TermValue[] = [];
        versions.forEach((v, i) => {
          const value = valueAt(i, slot);
          const prev = values.at(-1);
          const changed = prev !== undefined && same(prev.value) !== same(value);
          values.push({ draft: v.draft, value, ...(changed && v.block !== undefined && { block: v.block }) });
        });
        return values;
      };
      const moved = (values: TermValue[]) => values.some((v) => same(v.value) !== same(values[0]!.value));

      if (counts.size === 1) {
        now.forEach((figure, slot) => {
          const values = track(slot);
          if (moved(values)) out.push({ paragraph: index, clause: clauseOf(para.text), kind, lead: leadOf(para.text, figure.at), values });
        });
      } else {
        const values = track(null);
        if (moved(values)) out.push({ paragraph: index, clause: clauseOf(para.text), kind, lead: '', values });
      }
    }
  });
  return out;
}

/** Up to four words before position `at`, back to the start of the sentence or phrase (not across . ; : , or brackets). */
function leadOf(text: string, at: number): string {
  const before = text.slice(0, at);
  const from = Math.max(0, ...['. ', '; ', ': ', ', ', '(', ') '].map((s) => (before.lastIndexOf(s) === -1 ? 0 : before.lastIndexOf(s) + s.length)));
  const words = before.slice(from).trim().split(/\s+/).filter(Boolean);
  return words.slice(-4).join(' ');
}
