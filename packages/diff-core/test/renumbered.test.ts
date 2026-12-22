// A clause put in near the top of a long draft renumbers every clause after it.
import { describe, expect, it } from 'vitest';
import { compareDocuments } from '../src/index.ts';

const WORDS = 'the owner shall supply equipment described in schedule good working order hirer keep safe site times each month unless parties agree otherwise'.split(' ');
const clause = (k: number) => Array.from({ length: 40 }, (_, i) => WORDS[(k * 7 + i * (k % 11 + 1)) % WORDS.length]).join(' ') + ` ${k}`;
const numbered = (texts: string[], from: number) => texts.map((t, i) => ({ text: `${i + from}.\t${t}` }));

describe('a long draft renumbered', () => {
  const texts = Array.from({ length: 400 }, (_, k) => clause(k));
  it('pairs each clause with itself, and an edit between them with its own', () => {
    const edited = texts.map((t, k) => (k === 200 ? t.replace('shall', 'must') + ' and no later' : t));
    const { blocks, stats } = compareDocuments({ paragraphs: numbered(texts, 1) }, { paragraphs: [{ text: '1.\tA new clause first of all.' }, ...numbered(edited, 2)] });
    expect(stats).toMatchObject({ paragraphsInserted: 1, paragraphsDeleted: 0, paragraphsModified: 400 });
    expect(blocks[0]!.kind).toBe('insert');
    expect(blocks.slice(1).every((b) => b.kind === 'modify' && b.revisedIndex === b.originalIndex + 1)).toBe(true);
  });
});
