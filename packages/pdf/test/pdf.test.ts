import { compareDocuments, type DocumentText } from '@redline/diff-core';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { alignsOf, faceFor, layout, paragraphsOf, writeRedlinePdf, type Frame } from '../src/index.ts';

const doc = (...texts: string[]): DocumentText => ({ paragraphs: texts.map((text) => ({ text })) });
// Every character 1pt wide, so widths are easy to reason about.
const measure = (t: string) => [...t].length;
const frame = (over: Partial<Frame> = {}): Frame => ({ width: 20, top: 10, bottom: 100, firstTop: 10, lineHeight: 10, after: 5, ...over });

// Invented text.
const original = doc('1. Term. The lease runs for thirty-six (36) months.', '2. Rent. Rent is $1,000 a month.', '3. Pets. No pets.');
const revised = doc('1. Term. The lease runs for forty-eight (48) months.', '2. Rent. Rent is $1,200 a month.', '4. Parking. One space.');

describe('layout', () => {
  it('keeps formatted text in runs of its own, measured in its own face', () => {
    const r = compareDocuments(
      { paragraphs: [{ text: 'Rent is due.' }] },
      { paragraphs: [{ text: 'Rent is due.', runs: [{ text: 'Rent', bold: true }, { text: ' is ' }, { text: 'due', underline: true }, { text: '.' }] }] },
    );
    // Bold is twice as wide here.
    const wide = (t: string, fmt?: string) => [...t].length * (fmt?.includes('b') ? 2 : 1);
    const [page] = layout(paragraphsOf(r.blocks), frame({ width: 100 }), wide);
    expect(page!.lines[0]!.runs.map((x) => [x.kind, x.text, x.fmt ?? '', x.x])).toEqual([
      ['delete', 'Rent', '', 0],
      ['insert', 'Rent', 'b', 4],
      ['equal', ' is ', '', 12],
      ['delete', 'due', '', 16],
      ['insert', 'due', 'u', 19],
      ['equal', '.', '', 22],
    ]);
  });

  it('fills lines with whole words, keeping spaces off the ends of lines', () => {
    const [page] = layout([[{ kind: 'equal', text: 'The tenant shall pay the rent monthly.' }]], frame(), measure);
    const lines = page!.lines.map((l) => l.runs.map((r) => r.text).join(''));
    expect(lines).toEqual(['The tenant shall pay', 'the rent monthly.']);
    for (const l of page!.lines) expect(l.runs.reduce((n, r) => n + r.width, 0)).toBeLessThanOrEqual(20);
  });

  it('keeps each change’s kind and place on the line, and flags changed lines', () => {
    const r = compareDocuments(doc('Rent is 1,000 a month.'), doc('Rent is 1,200 a month.'));
    const [page] = layout(paragraphsOf(r.blocks), frame({ width: 100 }), measure);
    const runs = page!.lines[0]!.runs;
    expect(runs.map((x) => [x.kind, x.text, x.x])).toEqual([
      ['equal', 'Rent is ', 0],
      ['delete', '1,000', 8],
      ['insert', '1,200', 13],
      ['equal', ' a month.', 18],
    ]);
    expect(page!.lines[0]!.changed).toBe(true);
  });

  it('never breaks a line inside a word that spans a change', () => {
    const paras = [[{ kind: 'equal' as const, text: 'aaaaaaaaaaaaaaa $' }, { kind: 'insert' as const, text: '1,200' }]];
    const [page] = layout(paras, frame(), measure);
    expect(page!.lines.map((l) => l.runs.map((r) => r.text).join(''))).toEqual(['aaaaaaaaaaaaaaa', '$1,200']);
  });

  it('cuts a word wider than the column, and honours line breaks', () => {
    const [page] = layout([[{ kind: 'equal', text: `${'x'.repeat(45)}\nend` }]], frame(), measure);
    expect(page!.lines.map((l) => l.runs[0]!.text)).toEqual(['x'.repeat(20), 'x'.repeat(20), 'x'.repeat(5), 'end']);
  });

  it('starts a new page when the next line would pass the bottom, below the heading on the first', () => {
    const paras = Array.from({ length: 12 }, () => [{ kind: 'equal' as const, text: 'one line' }]);
    const pages = layout(paras, frame({ firstTop: 40 }), measure);
    // First page: 40, 55, 70, 85 (each line 10 + 5 after); the next would end at 110.
    expect(pages[0]!.lines.map((l) => l.top)).toEqual([40, 55, 70, 85]);
    expect(pages[1]!.lines[0]!.top).toBe(10);
    expect(pages.flatMap((p) => p.lines)).toHaveLength(12);
  });
});

describe('writeRedlinePdf', () => {
  it('writes a PDF on the draft’s page size, with its title', async () => {
    const page = { widthPt: 612, heightPt: 792, marginPt: { top: 72, right: 72, bottom: 72, left: 72 } };
    const bytes = await writeRedlinePdf(compareDocuments(original, revised), {
      page,
      font: { family: 'Calibri', sizePt: 11 },
      heading: 'Lease – draft 2',
      details: ['Compared with Lease – draft 1', '3 changes'],
      footer: 'Lease – draft 2 against Lease – draft 1',
      title: 'Lease redline',
      date: new Date('2026-03-15T09:30:00Z'),
    });
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getPage(0).getSize()).toEqual({ width: 612, height: 792 });
    expect(pdf.getTitle()).toBe('Lease redline');
  });

  it('runs onto more pages for a long draft, and prints characters the faces lack', async () => {
    const long = doc(...Array.from({ length: 120 }, (_, i) => `${i + 1}. Clause → text 合同 with a few words in it to wrap.`));
    const bytes = await writeRedlinePdf(compareDocuments(doc('x'), long), { heading: 'Long' });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });

  it('takes a line break in the heading, details or foot as a space', async () => {
    const bytes = await writeRedlinePdf(compareDocuments(original, revised), { heading: 'Lease\ndraft 2', details: ['Compared with\nLease'], footer: 'Lease\r\ndraft 2' });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });

  it('picks the standard face nearest the draft’s font', () => {
    expect(faceFor('Calibri')).toBe('sans');
    expect(faceFor('Times New Roman')).toBe('serif');
    expect(faceFor('Courier New')).toBe('mono');
    expect(faceFor(undefined)).toBe('serif');
  });
});

describe('alignment, sizes and colours', () => {
  const eq = (text: string) => [{ kind: 'equal' as const, text }];

  it('centres and right-aligns lines', () => {
    const [page] = layout([eq('Title'), eq('Signed')], frame(), measure, ['center', 'right']);
    expect(page!.lines.map((l) => l.runs[0]!.x)).toEqual([7.5, 14]);
  });

  it('justifies wrapped lines by widening their spaces, but not a paragraph’s last line', () => {
    const [page] = layout([eq('aaa bbb ccc ddd eee fff')], frame(), measure, ['justify']);
    const [first, last] = page!.lines;
    expect(first!.runs.map((r) => r.text).join('')).toBe('aaa bbb ccc ddd eee');
    expect(first!.spaceGap).toBe(0.25);
    expect(first!.runs.at(-1)!.x + first!.runs.at(-1)!.width).toBe(20);
    expect(last!.spaceGap).toBeUndefined();
  });

  it('makes a line taller for larger text on it', () => {
    const tall = frame({ lineHeightOf: (fmt) => (fmt?.includes('s24') ? 28 : 10) });
    const r = compareDocuments({ paragraphs: [{ text: 'Big' }] }, { paragraphs: [{ text: 'Big', runs: [{ text: 'Big', sizePt: 24 }] }] });
    const [page] = layout(paragraphsOf(r.blocks), tall, measure, alignsOf(r.blocks));
    expect(page!.lines[0]!.height).toBe(28);
  });

  it('writes a PDF with fonts, sizes, colours and alignment', async () => {
    const after: DocumentText = {
      paragraphs: [
        { text: 'EQUIPMENT LEASE', align: 'center', runs: [{ text: 'EQUIPMENT LEASE', bold: true, sizePt: 16 }] },
        { text: 'Rent is due monthly in advance on the first day.', align: 'justify', runs: [{ text: 'Rent', font: 'Arial', color: '1F3864' }, { text: ' is due monthly in advance on the first day.' }] },
      ],
    };
    const bytes = await writeRedlinePdf(compareDocuments(doc('EQUIPMENT LEASE', 'Rent is due monthly.'), after), { heading: 'Lease' });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
});

