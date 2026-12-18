import { describe, expect, it } from 'vitest';
import { compareDocuments, followUp, type DocumentText, type Redline } from '../src/index.ts';

// Invented text throughout.
const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
const TITLE = 'Garden Shed Hire';
const TERM = '1. Term. The shed is hired for six (6) months.';
const FEE = '2. Fee. The hirer pays $40 per week.';
const KEYS = '3. Keys. The owner keeps a spare key.';

/** The change to `paragraph` of the second draft in the round from the first, followed into the round after. */
function follow(d1: DocumentText, d2: DocumentText, d3: DocumentText, pick: (r: Redline) => number) {
  const r1 = compareDocuments(d1, d2);
  const r2 = compareDocuments(d2, d3);
  const block = pick(r1);
  return { result: followUp(r1, block, r2), r2 };
}
const changed = (r: Redline) => r.blocks.findIndex((b) => b.kind !== 'equal');

describe('followUp', () => {
  const d1 = doc(TITLE, TERM, FEE, KEYS);
  const d2 = doc(TITLE, TERM, '2. Fee. The hirer pays $55 per week.', KEYS);

  it('finds an edit put back as it was', () => {
    const { result, r2 } = follow(d1, d2, d1, changed);
    expect(result?.outcome).toBe('undone');
    expect(r2.blocks[result!.block!]!.kind).toBe('modify');
  });

  it('finds an edit changed again some other way', () => {
    const d3 = doc(TITLE, TERM, '2. Fee. The hirer pays $48 per week.', KEYS);
    expect(follow(d1, d2, d3, changed).result?.outcome).toBe('changed');
  });

  it('finds an edit the next draft left alone', () => {
    const d3 = doc(TITLE, TERM, '2. Fee. The hirer pays $55 per week.', KEYS, '4. Paint. The hirer may paint the shed.');
    expect(follow(d1, d2, d3, changed).result).toEqual({ outcome: 'kept' });
  });

  it('finds a paragraph put in, then taken out again', () => {
    const added = doc(TITLE, TERM, FEE, '2A. Deposit. The hirer pays a deposit of $100.', KEYS);
    expect(follow(d1, added, d1, changed).result?.outcome).toBe('undone');
  });

  it('finds a paragraph taken out, then put back or still out', () => {
    const removed = doc(TITLE, TERM, FEE);
    expect(follow(d1, removed, d1, changed).result?.outcome).toBe('undone');
    expect(follow(d1, removed, doc(TITLE, '1. Term. The shed is hired for nine (9) months.', FEE), changed).result).toEqual({ outcome: 'kept' });
  });

  it('says nothing for an unchanged block', () => {
    const r = compareDocuments(d1, d2);
    expect(followUp(r, 0, compareDocuments(d2, d1))).toBeNull();
  });
});
