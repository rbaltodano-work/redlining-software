import { describe, expect, it } from 'vitest';
import { changesBySection, compareDocuments, type DocumentText } from '../src/index.ts';

const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
const sections = (a: string[], b: string[]) => changesBySection(compareDocuments(doc(...a), doc(...b)));

const TERM = '1. Term. The licence runs for two years from the start date.';
const FEES = '2. Fees. The customer pays the fees below.';
const FEE_A = '(a) a setup fee of $500, payable on signing of this agreement';
const FEE_B = '(b) a monthly fee of $90, payable on the first day of the month';
const LAW = '3. Law. The law of Norway governs this agreement.';
const SIGNED = 'Signed by the parties on the date written above in two copies.';

describe('changesBySection', () => {
  it('is empty for identical drafts', () => {
    expect(sections([TERM, LAW], [TERM, LAW])).toEqual([]);
  });

  it('gathers a clause and the paragraphs under it', () => {
    const out = sections([TERM, FEES, FEE_A, FEE_B, LAW], [TERM, FEES, FEE_A.replace('$500', '$700'), FEE_B.replace('$90', '$95'), LAW]);
    expect(out).toHaveLength(1);
    expect(out[0]!.clause).toBe('2. Fees');
    expect(out[0]!.changes.map((c) => [c.removed, c.added])).toEqual([
      ['$500', '$700'],
      ['$90', '$95'],
    ]);
  });

  it('keeps lettered paragraphs with the last clause, but not a signature block after it', () => {
    const out = sections([TERM, FEES, FEE_A, SIGNED], [TERM, FEES, FEE_A.replace('$500', '$700'), SIGNED.replace('two', 'three')]);
    expect(out.map((s) => s.clause)).toEqual(['2. Fees', null]);
  });

  it('lists every edit in a paragraph', () => {
    const [s] = sections([TERM], [TERM.replace('two years', 'three years').replace('start date', 'signing date')]);
    expect(s!.changes).toHaveLength(1);
    expect(s!.changes[0]!.edits).toEqual([
      { removed: 'two', added: 'three' },
      { removed: 'start', added: 'signing' },
    ]);
  });

  it('counts words as the redline does, so the sections add up to the total', () => {
    const redline = compareDocuments(doc(TERM, FEES, FEE_A, LAW), doc(TERM.replace('two years', 'eighteen calendar months'), FEES, LAW, '4. Notices. Notices are given in writing.'));
    const all = changesBySection(redline).flatMap((s) => s.changes);
    expect(all.reduce((n, c) => n + c.wordsAdded, 0)).toBe(redline.stats.wordsInserted);
    expect(all.reduce((n, c) => n + c.wordsRemoved, 0)).toBe(redline.stats.wordsDeleted);
    expect(redline.stats.wordsInserted).toBeGreaterThan(0);
  });

  it('counts no words for a paragraph that only moved', () => {
    const out = sections([TERM, FEES, LAW], [FEES, LAW, TERM]);
    const moved = out.flatMap((s) => s.changes);
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.every((c) => c.moved && c.wordsAdded === 0 && c.wordsRemoved === 0)).toBe(true);
  });
});
