// Writes a redline as a PDF: the revised draft's text on its own page size and margins, insertions in green on a
// pale green highlight, deletions in red on a pale red highlight and struck through (so they still differ printed in
// black and white), a change bar in the left margin beside each changed line. A short heading on the first page says
// what was compared; each page's foot carries a line of the caller's and "Page N of M".
//
// Pure (pdf-lib, no DOM or Node APIs), so the same file comes out of the web app, React Native or a server.
// The PDF uses the standard Times, Helvetica or Courier faces (nearest to the draft's font) rather than embedding the
// draft's own, so line breaks are close to Word's but not the same, and characters those faces lack print as "?".

import { formatOf, type Redline } from '@redline/diff-core';
import type { DocFont, PageSetup, ParagraphSpacing } from '@redline/docx';
import { PDFDocument, StandardFonts, rgb, type Color, type PDFFont, type PDFPage } from 'pdf-lib';
import { alignsOf, layout, paragraphsOf, type Frame, type LaidPage } from './layout.ts';

export { alignsOf, layout, paragraphsOf, type Frame, type LaidPage, type Line, type Measure, type Run } from './layout.ts';

export interface RedlinePdfOptions {
  /** The revised draft's page, font and spacing. A4 with 1-inch margins and Times 12pt when missing. */
  page?: PageSetup;
  font?: DocFont;
  spacing?: ParagraphSpacing;
  /** First page's heading, e.g. the revised draft's name. */
  heading: string;
  /** Lines under the heading, e.g. what it was compared with and the count of changes. */
  details?: string[];
  /** At the foot of every page, left; "Page N of M" is on the right. */
  footer?: string;
  /** The PDF's title, author and creation date (File › Properties). */
  title?: string;
  author?: string;
  date?: Date;
}

const A4: PageSetup = { widthPt: 595.3, heightPt: 841.9, marginPt: { top: 72, right: 72, bottom: 72, left: 72 } };

// The review screen's colours on paper (app.css): ink, and the change colours mixed toward it.
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const INK = hex('#1a1613');
const DIM = hex('#6e665d');
const RULE = hex('#d9d2c5');
const BAR = hex('#8c8476');
const INS_TEXT = hex('#706b35');
const INS_FILL = hex('#a19a2e');
const INS_FILL_OPACITY = 0.3;
const DEL_TEXT = hex('#7b3736');
const DEL_FILL = hex('#af4949');
const DEL_FILL_OPACITY = 0.12;

/** Word's "single" line height for common fonts, as a multiple of the size (the same table as the web app's pages). */
const SINGLE_LINE: Record<string, number> = {
  calibri: 1.22, aptos: 1.2, cambria: 1.17, arial: 1.15, 'times new roman': 1.15, georgia: 1.14, garamond: 1.12,
};

type Face = 'serif' | 'sans' | 'mono';
/** Each face's regular, bold, italic and bold italic. */
const FACES: Record<Face, [StandardFonts, StandardFonts, StandardFonts, StandardFonts]> = {
  serif: [StandardFonts.TimesRoman, StandardFonts.TimesRomanBold, StandardFonts.TimesRomanItalic, StandardFonts.TimesRomanBoldItalic],
  sans: [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique],
  mono: [StandardFonts.Courier, StandardFonts.CourierBold, StandardFonts.CourierOblique, StandardFonts.CourierBoldOblique],
};

/** The standard face nearest the draft's font. */
export function faceFor(family: string | undefined): Face {
  const f = (family ?? '').toLowerCase();
  if (/courier|consolas|mono|menlo/.test(f)) return 'mono';
  if (/arial|helvetica|calibri|aptos|verdana|tahoma|segoe|roboto|inter|sans|gill|franklin|century gothic|lato|open/.test(f)) return 'sans';
  return 'serif';
}

export async function writeRedlinePdf(redline: Redline, o: RedlinePdfOptions): Promise<Uint8Array> {
  const pageSetup = o.page ?? A4;
  const { widthPt: W, heightPt: H, marginPt: m } = pageSetup;
  const size = o.font?.sizePt ?? 12;
  const single = SINGLE_LINE[o.font?.family?.toLowerCase() ?? ''] ?? 1.15;
  const lineHeight = o.spacing?.lineExactPt ?? size * single * (o.spacing?.lineMultiple ?? 1);
  const after = o.spacing?.afterPt ?? 0;

  const pdf = await PDFDocument.create();
  // Every standard face, regular, bold, italic and bold italic: a run's own font picks its family.
  const faces = {} as Record<Face, PDFFont[]>;
  for (const face of Object.keys(FACES) as Face[]) faces[face] = await Promise.all(FACES[face].map((f) => pdf.embedFont(f)));
  const bodyFace = faceFor(o.font?.family);
  const [body, bold] = faces[bodyFace] as [PDFFont, PDFFont];
  /** The face a run's formatting (diff-core's formatKey) calls for: its own font's family or the body's, bold, italic. */
  const faceOf = (fmt = '') => {
    const f = formatOf(fmt);
    return faces[f.font ? faceFor(f.font) : bodyFace][(f.bold ? 1 : 0) + (f.italic ? 2 : 0)]!;
  };
  /** The size a run's formatting calls for. */
  const sizeOf = (fmt = '') => formatOf(fmt).sizePt ?? size;
  const small = await pdf.embedFont(StandardFonts.Helvetica);
  const plain = printable(body);
  const plainSmall = printable(small);
  const plainBold = printable(bold);

  // The heading: name, detail lines, the key, a rule.
  const textWidth = W - m.left - m.right;
  const headingSize = Math.max(14, size + 4);
  const headingLines = wrapPlain(plainBold(o.heading), bold, headingSize, textWidth);
  const details = (o.details ?? []).map(plainSmall);
  let headY = m.top;
  const headOps: ((page: PDFPage) => void)[] = [];
  for (const line of headingLines) {
    const y = headY;
    headOps.push((p) => p.drawText(line, { x: m.left, y: H - y - headingSize * 0.9, size: headingSize, font: bold, color: INK }));
    headY += headingSize * 1.25;
  }
  headY += 4;
  for (const line of details) {
    const y = headY;
    headOps.push((p) => p.drawText(line, { x: m.left, y: H - y - 9 * 0.9, size: 9, font: small, color: DIM }));
    headY += 13;
  }
  {
    // Key: the two kinds of mark, as they look in the text.
    const y = headY + 4;
    headOps.push((p) => {
      let x = m.left;
      x = drawKey(p, small, x, H - y, 'Inserted', 'insert') + 14;
      drawKey(p, small, x, H - y, 'Deleted', 'delete');
    });
    headY += 22;
  }
  {
    const y = headY + 4;
    headOps.push((p) => p.drawLine({ start: { x: m.left, y: H - y }, end: { x: W - m.right, y: H - y }, thickness: 0.5, color: RULE }));
    headY += 4 + Math.max(18, lineHeight);
  }

  const frame: Frame = {
    width: textWidth,
    top: m.top,
    bottom: H - m.bottom,
    firstTop: headY,
    lineHeight,
    // Larger text makes its line taller, as in Word (but not under exact line spacing).
    lineHeightOf: o.spacing?.lineExactPt ? undefined : (fmt) => sizeOf(fmt) * single * (o.spacing?.lineMultiple ?? 1),
    after,
  };
  const paragraphs = paragraphsOf(redline.blocks).map((ps) => ps.map((p) => ({ ...p, text: plain(p.text.replace(/\t/g, '    ')) })));
  const pages = layout(paragraphs, frame, (t, fmt) => faceOf(fmt).widthOfTextAtSize(t, sizeOf(fmt)), alignsOf(redline.blocks));

  pages.forEach((laid, i) => {
    const page = pdf.addPage([W, H]);
    if (i === 0) headOps.forEach((op) => op(page));
    drawLines(page, laid, { left: m.left, height: H, size, faceOf, sizeOf });
    // Foot: the caller's line on the left, the page number on the right, halfway down the bottom margin.
    const footY = Math.max(18, m.bottom / 2) - 3;
    const label = `Page ${i + 1} of ${pages.length}`;
    if (o.footer) {
      const room = textWidth - small.widthOfTextAtSize(label, 8) - 24;
      page.drawText(fit(plainSmall(o.footer), small, 8, room), { x: m.left, y: footY, size: 8, font: small, color: DIM });
    }
    page.drawText(label, { x: W - m.right - small.widthOfTextAtSize(label, 8), y: footY, size: 8, font: small, color: DIM });
  });

  pdf.setTitle(o.title ?? o.heading);
  if (o.author) pdf.setAuthor(o.author);
  pdf.setCreator('Redline');
  pdf.setProducer('Redline');
  if (o.date) {
    pdf.setCreationDate(o.date);
    pdf.setModificationDate(o.date);
  }
  return pdf.save();
}

function drawLines(
  page: PDFPage,
  laid: LaidPage,
  g: { left: number; height: number; size: number; faceOf: (fmt?: string) => PDFFont; sizeOf: (fmt?: string) => number },
) {
  const { left, height, faceOf, sizeOf } = g;
  for (const line of laid.lines) {
    const lineHeight = line.height;
    // One baseline for the line, set by its largest text.
    const big = Math.max(g.size, ...line.runs.map((r) => sizeOf(r.fmt)));
    const baseline = height - (line.top + lineHeight / 2 + big * 0.28);
    const gap = line.spaceGap ?? 0;
    if (line.changed) {
      page.drawRectangle({ x: left - 14, y: height - line.top - lineHeight, width: 1.5, height: lineHeight, color: BAR });
    }
    for (const run of line.runs) {
      const x = left + run.x;
      const size = sizeOf(run.fmt);
      const fillH = Math.min(lineHeight, size * 1.2);
      // The highlight centred on this run's own text, on the line's shared baseline.
      const fillY = baseline + size * 0.28 - fillH / 2;
      if (run.kind === 'insert') {
        page.drawRectangle({ x, y: fillY, width: run.width, height: fillH, color: INS_FILL, opacity: INS_FILL_OPACITY });
      } else if (run.kind === 'delete') {
        page.drawRectangle({ x, y: fillY, width: run.width, height: fillH, color: DEL_FILL, opacity: DEL_FILL_OPACITY });
      }
      const f = formatOf(run.fmt ?? '');
      // Changed text keeps the redline's colours; unchanged text its own.
      const color = run.kind === 'insert' ? INS_TEXT : run.kind === 'delete' ? DEL_TEXT : f.color ? hex(`#${f.color}`) : INK;
      const font = faceOf(run.fmt);
      // Each word at its own measured place: viewers draw the standard faces with their own near-alike fonts, whose
      // widths drift over a long run and would close the gap before a highlight. Each word carries its trailing space,
      // so text copied out of the PDF keeps its spaces.
      let wx = x;
      for (const token of run.text.match(/^\s+|\S+\s*/g) ?? []) {
        if (/\S/.test(token)) page.drawText(token, { x: wx, y: baseline, size, font, color });
        wx += font.widthOfTextAtSize(token, size) + (/\s$/.test(token) ? gap : 0);
      }
      if (f.underline) {
        // Under the text, not its trailing space.
        const y = baseline - size * 0.12;
        const trimmed = run.text.replace(/\s+$/, '');
        const w = font.widthOfTextAtSize(trimmed, size) + gap * (trimmed.match(/\s+/g)?.length ?? 0);
        page.drawLine({ start: { x, y }, end: { x: x + w, y }, thickness: Math.max(0.5, size * 0.05), color });
      }
      if (f.strike && run.kind !== 'delete') {
        // Struck through in the draft itself, in the text's own colour.
        const y = baseline + size * 0.27;
        const w = font.widthOfTextAtSize(run.text.replace(/\s+$/, ''), size) + gap * (run.text.trimEnd().match(/\s+/g)?.length ?? 0);
        page.drawLine({ start: { x, y }, end: { x: x + w, y }, thickness: Math.max(0.5, size * 0.05), color });
      }
      if (run.kind === 'delete') {
        const y = baseline + size * 0.27;
        page.drawLine({ start: { x, y }, end: { x: x + run.width, y }, thickness: Math.max(0.6, size * 0.06), color: DEL_TEXT });
      }
    }
  }
}

function drawKey(page: PDFPage, font: PDFFont, x: number, top: number, label: string, kind: 'insert' | 'delete'): number {
  const size = 9;
  const w = font.widthOfTextAtSize(label, size);
  const pad = 3;
  const [fill, opacity, text]: [Color, number, Color] = kind === 'insert' ? [INS_FILL, INS_FILL_OPACITY, INS_TEXT] : [DEL_FILL, DEL_FILL_OPACITY, DEL_TEXT];
  const baseline = top - 10;
  page.drawRectangle({ x, y: baseline - 3, width: w + pad * 2, height: 13, color: fill, opacity });
  page.drawText(label, { x: x + pad, y: baseline, size, font, color: text });
  if (kind === 'delete') page.drawLine({ start: { x: x + pad, y: baseline + 3 }, end: { x: x + pad + w, y: baseline + 3 }, thickness: 0.6, color: text });
  return x + w + pad * 2;
}

/** Characters the standard faces can't print are swapped for near ones, or "?". */
const NEAR: Record<string, string> = {
  '‐': '-', '‑': '-', '‒': '-', '−': '-', '⁃': '-',
  ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ', ' ': ' ',
  '▪': '•', '◦': '•',
  '′': "'", '″': '"', '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≠': '!=',
  '­': '', '​': '', '‌': '', '‍': '', '﻿': '', '\r': '',
};

function printable(font: PDFFont): (text: string) => string {
  const ok = new Set(font.getCharacterSet());
  return (text) => {
    let out = '';
    for (const ch of text) {
      const code = ch.codePointAt(0)!;
      if (ok.has(code) || ch === '\n') out += ch;
      else out += NEAR[ch] ?? (/\s/.test(ch) ? ' ' : '?');
    }
    return out;
  };
}

function wrapPlain(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line || lines.length === 0) lines.push(line);
  return lines;
}

/** Cut to fit `width`, ending in "…". */
function fit(text: string, font: PDFFont, size: number, width: number): string {
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  let t = text;
  while (t && font.widthOfTextAtSize(`${t}…`, size) > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
