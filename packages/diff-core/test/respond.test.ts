import { describe, expect, it } from 'vitest';
import { compareDocuments, respondTo, type DocumentText } from '../src/index.ts';

const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
const texts = (ps: { text: string }[]) => ps.map((p) => p.text);
const changed = (blocks: { kind: string }[]) => blocks.flatMap((b, i) => (b.kind === 'equal' ? [] : [i]));

const before = doc(
  '1. The Tenant shall pay the Rent of 500 marks a month.',
  '2. The Landlord shall repair the roof.',
  '3. The Tenant may keep one cat.',
);
const after = doc(
  '1. The Tenant shall pay the Rent of 650 marks a month.',
  '3. The Tenant may keep one cat.',
  '4. The Tenant shall insure the garden shed.',
);

describe('respondTo', () => {
  const { blocks } = compareDocuments(before, after);

  it('is the later draft when every change is accepted', () => {
    expect(texts(respondTo(blocks, before, after, []))).toEqual(texts(after.paragraphs));
  });

  it('is the earlier draft when every change is pushed back', () => {
    expect(texts(respondTo(blocks, before, after, changed(blocks)))).toEqual(texts(before.paragraphs));
  });

  it('undoes only the changes pushed back', () => {
    const edit = blocks.findIndex((b) => b.kind === 'modify');
    const removed = blocks.findIndex((b) => b.kind === 'delete');
    expect(texts(respondTo(blocks, before, after, [edit, removed]))).toEqual([
      '1. The Tenant shall pay the Rent of 500 marks a month.',
      '2. The Landlord shall repair the roof.',
      '3. The Tenant may keep one cat.',
      '4. The Tenant shall insure the garden shed.',
    ]);
  });

  it('puts a moved paragraph back where it was, pushed back at either end', () => {
    const a = doc('Alpha clause about the lamps.', 'Beta clause about the gates.', 'Gamma clause about the wells.');
    const b = doc('Beta clause about the gates.', 'Gamma clause about the wells.', 'Alpha clause about the lamps.');
    const moved = compareDocuments(a, b).blocks;
    const ends = moved.flatMap((x, i) => ((x.kind === 'insert' && x.movedFrom !== undefined) || (x.kind === 'delete' && x.movedTo !== undefined) ? [i] : []));
    expect(ends).toHaveLength(2);
    for (const end of ends) expect(texts(respondTo(moved, a, b, [end]))).toEqual(texts(a.paragraphs));
  });
});
