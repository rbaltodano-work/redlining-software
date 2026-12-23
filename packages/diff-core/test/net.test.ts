import { describe, expect, it } from 'vitest';
import { clauseLedger, compareDocuments, editsBetween, inOneRun, sinceFirst, type DocumentText, type NetPart } from '../src/index.ts';

const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
/** A side as text, what changed in brackets. */
const show = (parts: NetPart[]) => parts.map((p) => (p.changed ? `[${p.text}]` : p.text)).join('');
/** Each changed clause: its state, and its edits as "first => now". */
const net = (...drafts: string[][]) => {
  const docs = drafts.map((d) => doc(...d));
  const redlines = docs.slice(1).map((d, i) => compareDocuments(docs[i]!, d));
  return clauseLedger(docs, redlines).rows.map((row) => {
    const n = sinceFirst(docs, redlines, row);
    return [row.clause, n.state, ...n.edits.map((e) => `${show(e.first)} => ${show(e.now)}`)];
  });
};

const TERM = (n: string) => `2. Term. The lease begins on the start date and continues for ${n} months, unless ended earlier under this agreement.`;
const RENT = (n: string) => `3. Rent. The tenant shall pay rent of ${n} per month in advance.`;
const USE = '4. Use. The tenant shall use the equipment only in its own business.';

describe('sinceFirst', () => {
  it('compares the first draft with the latest, whatever came between', () => {
    expect(net([RENT('$4,500')], [RENT('$4,200')], [RENT('$4,350')])).toEqual([
      ['3. Rent', 'changed', 'The tenant shall pay rent of [$4,500] per month in advance. => The tenant shall pay rent of [$4,350] per month in advance.'],
    ]);
  });

  it('takes a number written both ways as one change, with a few words either side', () => {
    expect(net([TERM('thirty-six (36)')], [TERM('forty-two (42)')])[0]![2]).toBe(
      '… the start date and continues for [thirty-six (36)] months, unless ended earlier under … => … the start date and continues for [forty-two (42)] months, unless ended earlier under …',
    );
  });

  it('says so when a clause is back to the words it began with', () => {
    expect(net([RENT('$4,500')], [RENT('$4,200')], [RENT('$4,500')])[0]!.slice(0, 2)).toEqual(['3. Rent', 'same']);
    expect(net([RENT('$4,500'), USE], [RENT('$4,500')], [RENT('$4,500'), USE])[0]!.slice(0, 2)).toEqual(['4. Use', 'same']);
  });

  it('gives a clause put in, taken out, or both, on the side it is on', () => {
    expect(net([RENT('$1')], [RENT('$1'), USE])).toEqual([['4. Use', 'added', ' => [The tenant shall use the equipment only in its own business.]']]);
    expect(net([RENT('$1'), USE], [RENT('$1')])).toEqual([['4. Use', 'removed', '[The tenant shall use the equipment only in its own business.] => ']]);
    expect(net([RENT('$1')], [RENT('$1'), USE], [RENT('$1')])[0]!.slice(0, 2)).toEqual(['4. Use', 'passing']);
  });

  it('shows what the first draft said of a clause changed and then taken out', () => {
    expect(net([RENT('$4,500'), USE], [RENT('$4,200'), USE], [USE])).toEqual([['3. Rent', 'removed', '[The tenant shall pay rent of $4,500 per month in advance.] => ']]);
  });

  it('keeps a clause’s new heading as one of its changes', () => {
    expect(net([USE], [USE.replace('Use.', 'Use of Equipment.')])[0]![2]).toContain('[');
  });
});

describe('editsBetween', () => {
  const both = (a: string, b: string) => editsBetween(a, b).map((e) => [show(e.first), show(e.now)]);

  it('has nothing for the same words', () => {
    expect(editsBetween('Costs are shared.', 'Costs are shared.')).toEqual([]);
  });

  it('shows where words went in', () => {
    expect(both('The owner shall repair it.', 'The owner shall promptly repair it.')).toEqual([['The owner shall repair it.', 'The owner shall [promptly ]repair it.']]);
  });

  it('keeps a figure’s sign with it', () => {
    expect(both('Interest is 1.5% a month.', 'Interest is 1.25% a month.')).toEqual([['Interest is [1.5%] a month.', 'Interest is [1.25%] a month.']]);
  });

  it('keeps far edits apart, and near ones together', () => {
    const middle = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(' ');
    expect(both(`Pay one ${middle(20)} by May.`, `Pay two ${middle(20)} by June.`)).toHaveLength(2);
    expect(both(`Pay one ${middle(4)} by May.`, `Pay two ${middle(4)} by June.`)).toHaveLength(1);
  });

  it('loses no words of either side in a short clause', () => {
    const a = 'Insure it for its full value, and name the owner on the policy.';
    const b = 'Insure it, for its replacement value, with a rated insurer, and name the owner as payee on the policy.';
    const flat = (side: 'first' | 'now') => editsBetween(a, b).flatMap((e) => e[side].map((p) => p.text)).join('');
    expect(flat('first')).toBe(a);
    expect(flat('now')).toBe(b);
  });

  it('shows a clause rewritten as a whole', () => {
    expect(both('Costs are shared by everyone equally.', 'The buyer alone pays all fees and taxes due at closing.')).toEqual([['[Costs are shared by everyone equally.]', '[The buyer alone pays all fees and taxes due at closing.]']]);
  });
});

describe('inOneRun', () => {
  /** Taken out in [-…-], put in in [+…+]. */
  const one = (a: string, b: string) =>
    editsBetween(a, b).map((e) =>
      inOneRun(e)
        .map((s) => (s.kind === 'delete' ? `[-${s.text}-]` : s.kind === 'insert' ? `[+${s.text}+]` : s.text))
        .join(''),
    );

  it('puts what was taken out before what went in for it', () => {
    expect(one('It runs for thirty (30) days.', 'It runs for sixty (60) days.')).toEqual(['It runs for [-thirty (30)-][+sixty (60)+] days.']);
  });

  it('keeps its place where a comma alone was put in or taken out', () => {
    const plain = 'Insure it for its value and name the owner as payee on the policy.';
    const comma = 'Insure it for its value, and name the owner as payee and insured on the policy.';
    expect(one(plain, comma)).toEqual(['Insure it for its value, and name the owner as payee [+and insured +]on the policy.']);
    expect(one(comma, plain)).toEqual(['Insure it for its value and name the owner as payee [-and insured -]on the policy.']);
  });

  it('reads as the later wording without what was taken out', () => {
    const a = 'Insure it for its full value, and name the owner on the policy.';
    const b = 'Insure it, for its replacement value, with a rated insurer, and name the owner as payee on the policy.';
    const now = (edits: ReturnType<typeof editsBetween>) => edits.flatMap((e) => inOneRun(e).filter((s) => s.kind !== 'delete').map((s) => s.text)).join('');
    expect(now(editsBetween(a, b))).toBe(b);
    expect(now(editsBetween(b, a))).toBe(a);
  });
});
