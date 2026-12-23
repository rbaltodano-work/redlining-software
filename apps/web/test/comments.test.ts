import { addComment, commentsIn, compareDocuments, type Paragraph } from '@redline/diff-core';
import { A4, readDocx } from '@redline/docx';
import { describe, expect, it } from 'vitest';
import { ASIDE, RAIL_ROOM, initialsOf, localStamp, railRoom } from '../src/components/Comments.tsx';
import { exportClean, exportFile } from '../src/exportRedline.ts';
import type { Draft, Run } from '../src/model.ts';

const before: Paragraph[] = [{ text: '1. The Tenant shall pay rent monthly.' }, { text: '2. The Tenant shall keep a dog.' }];
const after = addComment(
  [{ text: '1. The Tenant shall pay rent quarterly.' }, { text: '2. The Tenant shall keep a dog.' }],
  { id: '1', author: 'Dana Cole', initials: 'DC', date: '2026-12-22T09:30:00', text: 'Is this agreed?', replies: [{ author: 'Sam Reyes', text: 'Yes.' }] },
  { paragraph: 0, at: 29 },
  { paragraph: 0, at: 38 },
);
const draft = (paragraphs: Paragraph[]): Draft => ({ name: 'Lease', doc: { paragraphs }, layout: { font: {}, page: A4, spacing: {} }, date: { iso: '2026-12-22', source: 'written' } });
const read = async (f: File) => commentsIn(readDocx(new Uint8Array(await f.arrayBuffer())).paragraphs);

describe('comments in the files made', () => {
  it.each(['clean', 'redline'] as const)('are in the %s Word document, on their words', async (kind) => {
    const run = { original: draft(before), revised: draft(after), redline: compareDocuments({ paragraphs: before }, { paragraphs: after }) } as Run;
    const [got, ...more] = await read(kind === 'clean' ? exportClean(run.revised) : await exportFile(run, 'docx'));
    expect(more).toEqual([]);
    expect(got!.places).toEqual([{ paragraph: 0, start: 29, end: 38 }]);
    expect(got!.comment).toMatchObject({ author: 'Dana Cole', text: 'Is this agreed?', date: '2026-12-22T09:30:00', replies: [{ author: 'Sam Reyes', text: 'Yes.' }] });
  });
});

describe('the page beside its comments', () => {
  it('stays in the middle at full size while there is room, then moves over, then shrinks', () => {
    expect(railRoom(2000, 794, 56, 'centre')).toEqual({ lead: 0, pad: 0, scale: 1 });
    const mid = railRoom(1300, 794, 56, 'centre');
    expect(mid.scale).toBe(1);
    expect((1300 - mid.pad - 794) / 2 + mid.pad).toBe(RAIL_ROOM);
    const tight = railRoom(950, 794, 56, 'centre');
    expect(tight.scale).toBeLessThan(1);
    expect(tight.pad + 24).toBe(RAIL_ROOM);
  });
  it('is as it was with no comments', () => {
    expect(railRoom(1000, 794, 56, false)).toEqual({ lead: 0, pad: 0, scale: 1 });
    expect(railRoom(800, 794, 56, false).scale).toBeCloseTo(688 / 794);
  });
  it('keeps room at its left for the thumbnail of the other draft', () => {
    const left = (width: number, rail: false | 'centre') => {
      const { lead, pad, scale } = railRoom(width, 794, 56, rail, ASIDE);
      return { x: (width + lead - pad - 794 * scale) / 2, right: (width - lead + pad - 794 * scale) / 2, scale };
    };
    // In the middle while there is room, then as far over as the thumbnail needs, then smaller.
    expect(left(1300, false).x).toBe((1300 - 794) / 2);
    expect(left(1000, false)).toMatchObject({ x: ASIDE, scale: 1 });
    expect(left(870, false).x).toBeCloseTo(ASIDE);
    expect(left(870, false).scale).toBeLessThan(1);
    // Between the thumbnail and the comments.
    expect(left(1100, 'centre').x).toBeCloseTo(ASIDE);
    expect(left(1100, 'centre').right).toBeCloseTo(RAIL_ROOM);
  });
});

it('signs a comment as Word does', () => {
  expect(initialsOf('Dana Cole')).toBe('DC');
  expect(initialsOf(' (acting) dana ')).toBe('AD');
  expect(localStamp(new Date(2026, 0, 5, 9, 3, 7))).toBe('2026-01-05T09:03:07');
});
