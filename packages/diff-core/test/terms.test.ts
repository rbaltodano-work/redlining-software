import { describe, expect, it } from 'vitest';
import { compareDocuments, termsOverTime, type DocumentText } from '../src/index.ts';

// Invented text throughout.
const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
const rounds = (docs: DocumentText[]) => docs.slice(1).map((d, i) => compareDocuments(docs[i]!, d));
const values = (t: { values: { value: string }[] }) => t.values.map((v) => v.value);

const d1 = doc(
  'Boat Mooring Agreement',
  '1. Term. The mooring is let for twelve (12) months from the start date.',
  '2. Fee. The owner pays $300 per month, and a late fee of 2% on any payment more than ten (10) days late.',
  '3. Use. The berth may be used only for the boat named in the schedule.',
);
const d2 = doc(
  'Boat Mooring Agreement',
  '1. Term. The mooring is let for twenty-four (24) months from the start date.',
  '2. Fee. The owner pays $280 per month, and a late fee of 2% on any payment more than ten (10) days late.',
  '3. Use. The berth may be used only for the boat named in the schedule.',
);
const d3 = doc(
  'Boat Mooring Agreement',
  '1. Term. The mooring is let for twenty-four (24) months from the start date.',
  '2. Fee. The owner pays $290 per month, and a late fee of 2% on any payment more than fifteen (15) days late.',
  '3. Use. The berth may be used only for the boat named in the schedule.',
);
const docs = [d1, d2, d3];
const redlines = rounds(docs);

describe('termsOverTime', () => {
  const terms = termsOverTime(docs, redlines);

  it('follows each figure that changed through every draft', () => {
    const term = terms.find((t) => t.clause === '1. Term')!;
    expect(term.kind).toBe('time');
    expect(values(term)).toEqual(['twelve (12) months', 'twenty-four (24) months', 'twenty-four (24) months']);
    expect(term.lead).toBe('mooring is let for');
  });

  it('pairs figures in a clause by position, and leaves out the ones that never moved', () => {
    const fee = terms.filter((t) => t.clause === '2. Fee');
    expect(fee.map((t) => [t.kind, values(t)])).toEqual([
      ['money', ['$300', '$280', '$290']],
      ['time', ['ten (10) days', 'ten (10) days', 'fifteen (15) days']],
    ]);
    // The 2% late fee never changed.
    expect(fee.some((t) => values(t).includes('2%'))).toBe(false);
  });

  it('marks the drafts that changed a figure with the change to open', () => {
    const rent = terms.find((t) => t.clause === '2. Fee' && t.kind === 'money')!;
    expect(rent.values[0]!.block).toBeUndefined();
    expect(redlines[0]!.blocks[rent.values[1]!.block!]!.kind).toBe('modify');
    expect(redlines[1]!.blocks[rent.values[2]!.block!]!.kind).toBe('modify');
    // Draft 3 left the term as Draft 2 had it: nothing to open there.
    const term = terms.find((t) => t.clause === '1. Term')!;
    expect(term.values[2]!.block).toBeUndefined();
  });

  it('keeps a clause’s figures together when a draft has more or fewer of them', () => {
    const a = doc('1. Deposit. A deposit of $500 is paid on signing.');
    const b = doc('1. Deposit. A deposit of $500 is paid on signing, and $100 more on arrival.');
    const [t] = termsOverTime([a, b], rounds([a, b]));
    expect(t!.lead).toBe('');
    expect(values(t!)).toEqual(['$500', '$500 · $100']);
  });

  it('says nothing when no figure changed, or there is only one draft', () => {
    const a = doc('1. Use. The berth may be used for one boat for 12 months.');
    const b = doc('1. Use. The berth may be used for one sailing boat for 12 months.');
    expect(termsOverTime([a, b], rounds([a, b]))).toEqual([]);
    expect(termsOverTime([a], [])).toEqual([]);
  });
});

describe('termsOverTime leads', () => {
  it('stops at brackets and commas', () => {
    const a = doc('This Deed (the “Deed”) is made on 1 May 2026, and paid in advance, due on the first day.');
    const b = doc('This Deed (the “Deed”) is made on 9 May 2026, and paid in advance, due on the second day.');
    expect(termsOverTime([a, b], rounds([a, b])).map((t) => t.lead)).toEqual(['is made on', 'due on the']);
  });
});
