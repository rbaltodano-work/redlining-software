import { describe, expect, it } from 'vitest';
import { compareDocuments, formatKey, formatOf, normalizeRuns, runsOf, type DocumentText, type Paragraph } from '../src/index.ts';

// Invented text.
const plain = (text: string): Paragraph => ({ text });
const fmt = (...runs: Paragraph['runs'] & object): Paragraph => ({ text: runs.map((r) => r.text).join(''), runs });
const doc = (...paragraphs: Paragraph[]): DocumentText => ({ paragraphs });

describe('normalizeRuns', () => {
  it('joins neighbours with the same formatting and drops empty runs', () => {
    expect(normalizeRuns([{ text: 'The ' }, { text: '' }, { text: 'Tenant', bold: true }, { text: ' shall', bold: true }])).toEqual([
      { text: 'The ' },
      { text: 'Tenant shall', bold: true },
    ]);
  });

  it('is undefined when nothing is formatted', () => {
    expect(normalizeRuns([{ text: 'a' }, { text: 'b', bold: false }])).toBeUndefined();
    expect(runsOf({ text: 'ab', runs: [{ text: 'a' }, { text: 'b' }] })).toEqual([{ text: 'ab' }]);
  });
});

describe('compareDocuments with formatting', () => {
  it('keeps the formatting of paragraphs that did not change', () => {
    const p = fmt({ text: '1. Term.', bold: true }, { text: ' The lease runs for three years.' });
    const r = compareDocuments(doc(p), doc(p));
    expect(r.blocks).toEqual([{ kind: 'equal', text: p.text, runs: p.runs, originalIndex: 0, revisedIndex: 0 }]);
    expect(r.stats.paragraphsModified).toBe(0);
  });

  it('shows a word made bold as taken out plain and put back bold', () => {
    const r = compareDocuments(doc(plain('Rent is due monthly.')), doc(fmt({ text: 'Rent', bold: true }, { text: ' is due monthly.' })));
    expect(r.blocks).toHaveLength(1);
    const b = r.blocks[0]!;
    expect(b.kind).toBe('modify');
    if (b.kind !== 'modify') return;
    expect(b.segments).toEqual([
      { kind: 'delete', text: 'Rent' },
      { kind: 'insert', text: 'Rent', runs: [{ text: 'Rent', bold: true }] },
      { kind: 'equal', text: ' is due monthly.' },
    ]);
  });

  it('carries formatting through a text edit', () => {
    const r = compareDocuments(
      doc(fmt({ text: 'Rent', italic: true }, { text: ' is $1,000.' })),
      doc(fmt({ text: 'Rent', italic: true }, { text: ' is $1,200.' })),
    );
    const b = r.blocks[0]!;
    if (b.kind !== 'modify') throw new Error('expected an edit');
    expect(b.segments[0]).toEqual({ kind: 'equal', text: 'Rent is $', runs: [{ text: 'Rent', italic: true }, { text: ' is $' }] });
    expect(b.segments.filter((s) => s.kind === 'insert').map((s) => s.text)).toEqual(['1,200']);
  });

  it('keeps an added paragraph’s formatting', () => {
    const added = fmt({ text: 'Parking', underline: true }, { text: '. One space is included.' });
    const r = compareDocuments(doc(plain('Rent is due monthly.')), doc(plain('Rent is due monthly.'), added));
    expect(r.blocks[1]).toEqual({ kind: 'insert', text: added.text, runs: added.runs, revisedIndex: 1 });
  });
});

describe('font, size, colour and alignment', () => {
  it('reads keys back as the formatting they stand for', () => {
    const f = { bold: true, font: 'Arial', sizePt: 10.5, color: '1F3864' };
    expect(formatOf(formatKey(f))).toEqual(f);
    expect(formatKey({})).toBe('');
  });

  it('joins neighbours only when font, size and colour match too', () => {
    expect(normalizeRuns([{ text: 'Net ', color: 'C00000' }, { text: 'rent', color: 'C00000' }, { text: '.', color: '1F3864' }])).toEqual([
      { text: 'Net rent', color: 'C00000' },
      { text: '.', color: '1F3864' },
    ]);
  });

  it('shows a word put in another colour, font or size as taken out and put back', () => {
    for (const change of [{ color: 'C00000' }, { font: 'Arial' }, { sizePt: 14 }]) {
      const r = compareDocuments(doc(plain('Rent is due monthly.')), doc(fmt({ text: 'Rent', ...change }, { text: ' is due monthly.' })));
      const b = r.blocks[0]!;
      if (b.kind !== 'modify') throw new Error('expected an edit');
      expect(b.segments.slice(0, 2)).toEqual([
        { kind: 'delete', text: 'Rent' },
        { kind: 'insert', text: 'Rent', runs: [{ text: 'Rent', ...change }] },
      ]);
    }
  });

  it('keeps an unchanged paragraph’s alignment', () => {
    const p: Paragraph = { text: 'EQUIPMENT LEASE', align: 'center' };
    expect(compareDocuments(doc(p), doc(p)).blocks).toEqual([{ kind: 'equal', text: p.text, align: 'center', originalIndex: 0, revisedIndex: 0 }]);
  });

  it('shows a paragraph aligned differently as taken out and put back whole', () => {
    const r = compareDocuments(doc(plain('EQUIPMENT LEASE')), doc({ text: 'EQUIPMENT LEASE', align: 'center' }));
    expect(r.blocks).toEqual([
      {
        kind: 'modify',
        segments: [
          { kind: 'delete', text: 'EQUIPMENT LEASE' },
          { kind: 'insert', text: 'EQUIPMENT LEASE' },
        ],
        align: 'center',
        originalIndex: 0,
        revisedIndex: 0,
      },
    ]);
  });
});
