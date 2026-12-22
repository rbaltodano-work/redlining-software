import { compareDocuments, type DocumentText } from '@redline/diff-core';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readDocx, writeDocx, writeRedlineDocx } from '../src/index.ts';

const doc = (...texts: string[]): DocumentText => ({ paragraphs: texts.map((text) => ({ text })) });
const when = new Date('2026-03-15T09:30:12.345Z');

// Invented text.
const original = doc(
  '1. Term. The lease runs for thirty-six (36) months.',
  '2. Rent. Rent is $1,000 a month.',
  '3. Pets. No pets are allowed.',
);
const revised = doc(
  '1. Term. The lease runs for forty-eight (48) months.',
  '2. Rent. Rent is $1,200 a month, paid in advance.',
  '4. Parking. One space is included.',
);

describe('writeRedlineDocx', () => {
  const redline = compareDocuments(original, revised);
  const bytes = writeRedlineDocx(redline, { author: 'Redline', date: when, title: 'Lease redline' });
  const xml = strFromU8(unzipSync(bytes)['word/document.xml']!);

  it('reads back as the revised draft once its changes are accepted', () => {
    expect(readDocx(bytes).paragraphs).toEqual(revised.paragraphs);
  });

  it('marks insertions and deletions as tracked changes, with author and date', () => {
    expect(xml).toContain('<w:del w:id=');
    expect(xml).toContain('<w:ins w:id=');
    expect(xml).toContain('w:author="Redline" w:date="2026-03-15T09:30:12Z"');
    expect(xml).toContain('<w:delText xml:space="preserve">1,000</w:delText>');
    expect(xml).toContain('<w:t xml:space="preserve">1,200</w:t>');
  });

  it('marks a whole removed or added paragraph’s mark too', () => {
    expect(xml).toMatch(/<w:p><w:pPr><w:rPr><w:del [^>]*\/><\/w:rPr><\/w:pPr><w:del [^>]*><w:r><w:delText xml:space="preserve">3\. Pets/);
    expect(xml).toMatch(/<w:p><w:pPr><w:rPr><w:ins [^>]*\/><\/w:rPr><\/w:pPr><w:ins [^>]*><w:r><w:t xml:space="preserve">4\. Parking/);
  });

  it('gives every change its own id', () => {
    const ids = [...xml.matchAll(/w:id="(\d+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the page, font and spacing it is given', () => {
    const page = { widthPt: 612, heightPt: 792, marginPt: { top: 54, right: 72, bottom: 54, left: 90 } };
    const out = readDocx(
      writeRedlineDocx(redline, {
        author: 'Redline',
        date: when,
        page,
        font: { family: 'Calibri', sizePt: 11 },
        spacing: { afterPt: 8, lineMultiple: 1.08 },
      }),
    );
    expect(out.page).toEqual(page);
    expect(out.font).toEqual({ family: 'Calibri', sizePt: 11 });
    expect(out.spacing.afterPt).toBe(8);
    expect(out.spacing.lineMultiple).toBeCloseTo(1.08, 2);
    expect(out.saved).toEqual({ created: '2026-03-15', modified: '2026-03-15' });
  });

  it('writes tabs and line breaks as Word’s own, and escapes markup', () => {
    const r = compareDocuments(doc('A\tB'), doc('A\tB & <C>\nD'));
    const out = writeRedlineDocx(r, { author: 'A "B"', date: when });
    const x = strFromU8(unzipSync(out)['word/document.xml']!);
    expect(x).toContain('<w:tab/>');
    expect(x).toContain('<w:br/>');
    expect(x).toContain('&amp; &lt;C&gt;');
    expect(x).toContain('w:author="A &quot;B&quot;"');
    expect(readDocx(out).paragraphs.map((p) => p.text)).toEqual(['A\tB & <C>\nD']);
  });

  it('writes bold, italic and underline, and reads them back', () => {
    const before: DocumentText = { paragraphs: [{ text: '5. Notices. In writing.' }] };
    const after: DocumentText = {
      paragraphs: [
        {
          text: '5. Notices. In writing only.',
          runs: [{ text: '5. Notices.', bold: true }, { text: ' In writing ' }, { text: 'only', italic: true, underline: true }, { text: '.' }],
        },
      ],
    };
    const out = writeRedlineDocx(compareDocuments(before, after), { author: 'Redline', date: when });
    const body = strFromU8(unzipSync(out)['word/document.xml']!);
    expect(body).toContain('<w:rPr><w:b/></w:rPr>');
    expect(body).toContain('<w:rPr><w:i/><w:u w:val="single"/></w:rPr>');
    expect(readDocx(out).paragraphs).toEqual(after.paragraphs);
  });

  it('writes font, size, colour and alignment, and reads them back', () => {
    const before: DocumentText = { paragraphs: [{ text: 'EQUIPMENT LEASE' }, { text: 'Rent is due monthly.' }] };
    const after: DocumentText = {
      paragraphs: [
        { text: 'EQUIPMENT LEASE', align: 'center' },
        {
          text: 'Rent is due monthly.',
          align: 'justify',
          runs: [{ text: 'Rent', font: 'Arial', sizePt: 14, color: 'C00000', bold: true }, { text: ' is due monthly.' }],
        },
      ],
    };
    const out = writeRedlineDocx(compareDocuments(before, after), { author: 'Redline', date: when });
    const body = strFromU8(unzipSync(out)['word/document.xml']!);
    expect(body).toContain('<w:jc w:val="center"/>');
    expect(body).toContain('<w:jc w:val="both"/>');
    expect(body).toContain('<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:b/><w:color w:val="C00000"/><w:sz w:val="28"/>');
    expect(readDocx(out).paragraphs).toEqual(after.paragraphs);
  });
});

describe('writeDocx', () => {
  const draft: DocumentText = {
    paragraphs: [
      { text: 'SERVICE AGREEMENT', align: 'center', runs: [{ text: 'SERVICE AGREEMENT', bold: true, sizePt: 16, color: '1F3864' }] },
      { text: '1. Fees. $1,200 & costs\nper month.' },
      { text: 'Signed:\t____', align: 'justify' },
    ],
  };
  const page = { widthPt: 612, heightPt: 792, marginPt: { top: 54, right: 72, bottom: 54, left: 90 } };
  const bytes = writeDocx(draft, { author: 'Redline', date: when, title: 'Services', page, font: { family: 'Georgia', sizePt: 11 }, spacing: { afterPt: 8 } });

  it('reads back as the same draft, on the same page in the same font', () => {
    const out = readDocx(bytes);
    expect(out.paragraphs).toEqual(draft.paragraphs);
    expect(out.page).toEqual(page);
    expect(out.font).toEqual({ family: 'Georgia', sizePt: 11 });
    expect(out.spacing.afterPt).toBe(8);
  });

  it('has nothing tracked in it', () => {
    const xml = strFromU8(unzipSync(bytes)['word/document.xml']!);
    expect(xml).not.toMatch(/<w:(ins|del|delText)\b/);
  });
});
