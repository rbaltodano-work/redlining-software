import { compareDocuments, type DocumentText } from '@redline/diff-core';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream, type PDFPage } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { writeRedlinePdf } from '../src/index.ts';

/** A page's font entries (name → standard face), and each piece of text drawn on it with the face it is drawn in. */
function readPage(page: PDFPage) {
  const { Font, Contents } = page.node.normalizedEntries();
  const { context } = page.doc;
  const faces = new Map(
    Font.entries().map(([key, ref]) => [key.asString(), context.lookup(ref, PDFDict).lookup(PDFName.of('BaseFont'), PDFName).asString().slice(1)]),
  );
  // pdf-lib puts an empty stream of its own before and after the page's when it opens one.
  const streams = (Contents as PDFArray).asArray().flatMap((ref) => {
    const stream = context.lookup(ref);
    return stream instanceof PDFRawStream ? [decodePDFRawStream(stream).decode()] : [];
  });
  const ops = streams.map((s) => new TextDecoder('latin1').decode(s)).join('\n');
  const drawn: { text: string; face: string | undefined }[] = [];
  let face: string | undefined;
  for (const [, font, hex] of ops.matchAll(/(\/\S+) [\d.]+ Tf|<([0-9A-F]*)> Tj/gi)) {
    if (font) face = faces.get(font);
    else drawn.push({ text: hex!.replace(/../g, (h) => String.fromCharCode(parseInt(h, 16))).trim(), face });
  }
  return { entries: faces.size, drawn };
}

// Invented text: each word says which face it belongs in.
const FACE: Record<string, string> = {
  plain: 'Times-Roman',
  old: 'Times-Roman',
  new: 'Times-Roman',
  bold: 'Times-Bold',
  italic: 'Times-Italic',
  both: 'Times-BoldItalic',
  sans: 'Helvetica',
  mono: 'Courier',
  Heading: 'Times-Bold',
  Detail: 'Helvetica',
  Inserted: 'Helvetica',
  Deleted: 'Helvetica',
  Foot: 'Helvetica',
  Page: 'Helvetica',
};
const paragraph = (changed: string) => {
  const runs = [
    { text: `plain plain plain ${changed} ` },
    { text: 'bold bold bold bold ', bold: true },
    { text: 'italic italic italic italic ', italic: true },
    { text: 'both both both both ', bold: true, italic: true },
    { text: 'sans sans sans sans ', font: 'Arial' },
    { text: 'mono mono mono mono ', font: 'Courier New' },
    { text: 'plain plain plain plain' },
  ];
  return { text: runs.map((r) => r.text).join(''), runs };
};
const draft = (changed: string): DocumentText => ({ paragraphs: Array.from({ length: 80 }, () => paragraph(changed)) });

describe('fonts on the page', () => {
  it('draws every word in its own face, listing few fonts on each page', async () => {
    const bytes = await writeRedlinePdf(compareDocuments(draft('old'), draft('new')), { heading: 'Heading', details: ['Detail'], footer: 'Foot' });
    const pages = (await PDFDocument.load(bytes)).getPages().map(readPage);
    expect(pages.length).toBeGreaterThan(2);

    for (const { drawn, entries } of pages) {
      expect(drawn.length).toBeGreaterThan(100);
      for (const { text, face } of drawn) expect([text, face]).toEqual([text, FACE[text.split(' ')[0]!]]);
      expect(entries).toBeLessThan(drawn.length / 3);
    }

    // Page 2 opens in the face page 1's text ended in, and still has to be set to it.
    const last = pages[0]!.drawn.filter((d) => !/^(Foot|Page)/.test(d.text)).at(-1)!;
    expect(last.face).toBe('Times-Roman');
    expect(pages[1]!.drawn[0]).toEqual({ text: 'plain', face: 'Times-Roman' });
  });

  it('lists a handful of fonts on a page of plain text', async () => {
    const plain: DocumentText = { paragraphs: Array.from({ length: 60 }, () => ({ text: 'plain '.repeat(30).trim() })) };
    const bytes = await writeRedlinePdf(compareDocuments(plain, plain), { heading: 'Heading' });
    for (const { drawn, entries } of (await PDFDocument.load(bytes)).getPages().map(readPage)) {
      expect(drawn.length).toBeGreaterThan(100);
      expect(entries).toBeLessThan(10);
    }
  });
});
