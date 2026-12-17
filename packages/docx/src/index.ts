// Reads the body text of a Word (.docx) file into paragraphs for the diff engine.
// Uses fflate (unzip) and @xmldom/xmldom (XML) rather than browser APIs, so it also runs in Node and React Native.
//
// Known gaps (see docs/decisions.md): automatic list numbering ("1.", "(a)") is not in the text yet,
// headers, footers, footnotes and comments are skipped, and existing tracked changes are read as if accepted.

import { normalizeRuns, type Align, type DocumentText, type Paragraph, type TextRun } from '@redline/diff-core';
import { DOMParser, type Element, type Node } from '@xmldom/xmldom';
import { strFromU8, unzipSync } from 'fflate';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const ELEMENT_NODE = 1;

export { findDocumentDate, type FoundDate, type IsoDate } from './dates.ts';
export { writeRedlineDocx, type RedlineDocxOptions } from './write.ts';

/** A file that can't be read as a Word document. `message` is written for the user. */
export class DocxReadError extends Error {
  override name = 'DocxReadError';
}

/** The document's body font, from its default paragraph style. Either part may be missing. */
export interface DocFont {
  family?: string;
  sizePt?: number;
}

/** Page size and margins in points, from the document's last section (w:sectPr). */
export interface PageSetup {
  widthPt: number;
  heightPt: number;
  marginPt: { top: number; right: number; bottom: number; left: number };
}

/** Body paragraph spacing from the default paragraph style. Missing parts mean Word's own defaults. */
export interface ParagraphSpacing {
  afterPt?: number;
  /** Line spacing as a multiple of single (w:lineRule auto). */
  lineMultiple?: number;
  /** Exact or minimum line height in points (w:lineRule exact / atLeast). */
  lineExactPt?: number;
}

/** Dates Word keeps in the file's properties (docProps/core.xml), as `YYYY-MM-DD`. Either may be missing. */
export interface DocxDates {
  created?: string;
  modified?: string;
}

export interface DocxDocument extends DocumentText {
  font: DocFont;
  page?: PageSetup;
  spacing: ParagraphSpacing;
  saved: DocxDates;
}

/** A4 with 2.54 cm (1 inch) margins: Word's default page outside the US. */
export const A4: PageSetup = { widthPt: 595.3, heightPt: 841.9, marginPt: { top: 72, right: 72, bottom: 72, left: 72 } };

const WANTED = new Set(['word/document.xml', 'word/styles.xml', 'word/theme/theme1.xml', 'docProps/core.xml']);

export function readDocx(bytes: Uint8Array): DocxDocument {
  let xml: string;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => WANTED.has(f.name) });
    const entry = files['word/document.xml'];
    if (!entry) throw new Error('no word/document.xml');
    xml = strFromU8(entry);
  } catch {
    throw new DocxReadError(
      'It isn’t a Word (.docx) file. If it’s an older .doc file or a PDF, open it in Word and save it as .docx.',
    );
  }

  let body: Element | undefined;
  try {
    const dom = new DOMParser().parseFromString(xml, 'application/xml');
    body = dom.getElementsByTagNameNS(W, 'body')[0] ?? undefined;
  } catch {
    body = undefined;
  }
  if (!body) throw new DocxReadError('The file is damaged: Word’s document text couldn’t be found inside it.');

  const paragraphs: Paragraph[] = [];
  const font = readFont(files);
  const all = body.getElementsByTagNameNS(W, 'p');
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (!p) continue;
    const para = paragraphContent(p, font);
    // Blank paragraphs are layout, not content; dropping them keeps spacing edits out of the redline.
    if (para.text.trim() !== '') paragraphs.push(para);
  }
  const styles = parseXml(files['word/styles.xml']);
  const doc: DocxDocument = { paragraphs, font, spacing: readSpacing(styles), saved: readSaved(files) };
  const page = readPage(body);
  if (page) doc.page = page;
  return doc;
}

const DCTERMS = 'http://purl.org/dc/terms/';

/** When Word says the file was created and last saved. Only the calendar date is kept. */
function readSaved(files: Record<string, Uint8Array>): DocxDates {
  const core = parseXml(files['docProps/core.xml']);
  if (!core) return {};
  const take = (name: string) => {
    const v = core.getElementsByTagNameNS(DCTERMS, name)[0]?.textContent?.trim() ?? '';
    return /^\d{4}-\d{2}-\d{2}/.test(v) && !v.startsWith('1601') ? v.slice(0, 10) : undefined;
  };
  const out: DocxDates = {};
  const created = take('created');
  const modified = take('modified');
  if (created) out.created = created;
  if (modified) out.modified = modified;
  return out;
}

const twipsToPt = (v: string | null | undefined) => {
  const n = Number(v);
  return v != null && v !== '' && Number.isFinite(n) ? n / 20 : undefined;
};

/** The body's own w:sectPr (its last child) gives the final section's page; earlier sections aren't read. */
function readPage(body: Element): PageSetup | undefined {
  let sect: Element | undefined;
  for (let c = body.lastChild; c; c = c.previousSibling) {
    if (c.nodeType === ELEMENT_NODE && (c as Element).namespaceURI === W && (c as Element).localName === 'sectPr') {
      sect = c as Element;
      break;
    }
  }
  const size = sect ? childNS(sect, W, 'pgSz') : undefined;
  const width = twipsToPt(size?.getAttributeNS(W, 'w'));
  const height = twipsToPt(size?.getAttributeNS(W, 'h'));
  if (!sect || !width || !height) return undefined;
  const mar = childNS(sect, W, 'pgMar');
  // Negative top/bottom margins mean "fixed, text may not push them"; the distance is what matters here.
  const m = (side: string, fallback: number) => Math.abs(twipsToPt(mar?.getAttributeNS(W, side)) ?? fallback);
  return {
    widthPt: width,
    heightPt: height,
    marginPt: { top: m('top', 72), right: m('right', 72), bottom: m('bottom', 72), left: m('left', 72) },
  };
}

/** Spacing after body paragraphs and their line spacing: document defaults, overridden by the Normal style. */
function readSpacing(styles: ReturnType<typeof parseXml>): ParagraphSpacing {
  if (!styles) return {};
  const out: ParagraphSpacing = {};
  const take = (pPr: Element | undefined) => {
    const s = pPr ? childNS(pPr, W, 'spacing') : undefined;
    if (!s) return;
    const after = twipsToPt(s.getAttributeNS(W, 'after'));
    if (after !== undefined) out.afterPt = after;
    const line = Number(s.getAttributeNS(W, 'line'));
    if (line > 0) {
      const rule = s.getAttributeNS(W, 'lineRule') || 'auto';
      if (rule === 'auto') {
        out.lineMultiple = line / 240;
        delete out.lineExactPt;
      } else {
        out.lineExactPt = line / 20;
        delete out.lineMultiple;
      }
    }
  };
  const defaults = styles.getElementsByTagNameNS(W, 'pPrDefault')[0];
  take(defaults ? childNS(defaults, W, 'pPr') : undefined);
  const normal = defaultParagraphStyle(styles);
  take(normal ? childNS(normal, W, 'pPr') : undefined);
  return out;
}

function defaultParagraphStyle(styles: NonNullable<ReturnType<typeof parseXml>>): Element | undefined {
  const all = styles.getElementsByTagNameNS(W, 'style');
  for (let i = 0; i < all.length; i++) {
    const s = all[i];
    if (s && s.getAttributeNS(W, 'type') === 'paragraph' && ['1', 'true', 'on'].includes(s.getAttributeNS(W, 'default') ?? '')) {
      return s;
    }
  }
  return undefined;
}

const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';

/**
 * The body font: the document defaults (w:docDefaults), overridden by the default paragraph style ("Normal").
 * A theme font (e.g. minorHAnsi) is looked up in the theme. Best effort: anything unreadable is left out.
 */
function readFont(files: Record<string, Uint8Array>): DocFont {
  const styles = parseXml(files['word/styles.xml']);
  if (!styles) return {};
  let fonts: Element | undefined;
  let size: Element | undefined;
  const take = (rPr: Element | undefined) => {
    if (!rPr) return;
    fonts = childNS(rPr, W, 'rFonts') ?? fonts;
    size = childNS(rPr, W, 'sz') ?? size;
  };
  const defaults = styles.getElementsByTagNameNS(W, 'rPrDefault')[0];
  take(defaults ? childNS(defaults, W, 'rPr') : undefined);
  const normal = defaultParagraphStyle(styles);
  take(normal ? childNS(normal, W, 'rPr') : undefined);

  const font: DocFont = {};
  const family = fonts?.getAttributeNS(W, 'ascii') || themeFont(files, fonts?.getAttributeNS(W, 'asciiTheme') ?? '');
  if (family) font.family = family;
  const halfPoints = Number(size?.getAttributeNS(W, 'val'));
  if (halfPoints > 0) font.sizePt = halfPoints / 2;
  return font;
}

function themeFont(files: Record<string, Uint8Array>, theme: string): string | undefined {
  if (!theme) return undefined;
  const dom = parseXml(files['word/theme/theme1.xml']);
  const which = theme.startsWith('major') ? 'majorFont' : 'minorFont';
  const group = dom?.getElementsByTagNameNS(A, which)[0];
  const latin = group ? childNS(group, A, 'latin') : undefined;
  return latin?.getAttribute('typeface') || undefined;
}

function parseXml(bytes: Uint8Array | undefined) {
  if (!bytes) return undefined;
  try {
    return new DOMParser().parseFromString(strFromU8(bytes), 'application/xml');
  } catch {
    return undefined;
  }
}

function childNS(parent: Element, ns: string, localName: string): Element | undefined {
  for (let c = parent.firstChild; c; c = c.nextSibling) {
    if (c.nodeType === ELEMENT_NODE && (c as Element).namespaceURI === ns && (c as Element).localName === localName) {
      return c as Element;
    }
  }
  return undefined;
}

type Format = Omit<TextRun, 'text'>;
const OFF = new Set(['0', 'false', 'off', 'none']);

/** A run's own bold, italic, underline, font, size and colour (w:rPr), on top of what it sits in. Formatting from
 * styles isn't read; a theme font is taken as the body font. */
function runFormat(r: Element, outer: Format): Format {
  const rPr = childNS(r, W, 'rPr');
  if (!rPr) return outer;
  const f: Format = { ...outer };
  const on = (name: string) => {
    const el = childNS(rPr, W, name);
    if (!el) return undefined;
    const v = el.getAttributeNS(W, 'val');
    return v === null || v === '' || !OFF.has(v.toLowerCase());
  };
  const b = on('b');
  const i = on('i');
  const u = on('u');
  if (b !== undefined) f.bold = b;
  if (i !== undefined) f.italic = i;
  if (u !== undefined) f.underline = u;
  const family = childNS(rPr, W, 'rFonts')?.getAttributeNS(W, 'ascii');
  if (family) f.font = family;
  const halfPoints = Number(childNS(rPr, W, 'sz')?.getAttributeNS(W, 'val') ?? '');
  if (halfPoints > 0) f.sizePt = halfPoints / 2;
  const color = childNS(rPr, W, 'color')?.getAttributeNS(W, 'val') ?? '';
  if (/^[0-9a-f]{6}$/i.test(color)) f.color = color.toUpperCase();
  else if (color.toLowerCase() === 'auto') delete f.color;
  return f;
}

/** A paragraph's alignment (w:jc), when not left. */
function paragraphAlign(p: Element): Align | undefined {
  const pPr = childNS(p, W, 'pPr');
  const v = (pPr && childNS(pPr, W, 'jc')?.getAttributeNS(W, 'val')) || '';
  if (v === 'center') return 'center';
  if (v === 'right' || v === 'end') return 'right';
  if (v === 'both' || v === 'distribute') return 'justify';
  return undefined;
}

/** Text of one w:p, with its runs' formatting and its alignment, without the text of paragraphs nested inside it
 * (text boxes), which are read on their own. A run's font, size and colour are left out where they are the body's
 * own (many files repeat them on every run), so they don't show as formatting, or as changes between two drafts. */
function paragraphContent(p: Element, body: DocFont = {}): Paragraph {
  const runs: TextRun[] = [];
  const add = (text: string, f: Format) => {
    const run: TextRun = { text, ...f };
    if (run.font && run.font.toLowerCase() === (body.family ?? '').toLowerCase()) delete run.font;
    if (run.sizePt && run.sizePt === body.sizePt) delete run.sizePt;
    if (run.color === '000000') delete run.color;
    runs.push(run);
  };
  const walk = (node: Node, f: Format) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType !== ELEMENT_NODE) continue;
      const el = child as Element;
      if (el.namespaceURI !== W) {
        walk(el, f);
        continue;
      }
      switch (el.localName) {
        case 'p': // nested paragraph: counted separately
        case 'del': // tracked deletion: read the document as if changes were accepted
        case 'moveFrom':
        case 'rPr':
        case 'pPr':
          break;
        case 'r':
          walk(el, runFormat(el, f));
          break;
        case 't':
          add(el.textContent ?? '', f);
          break;
        case 'tab':
          add('\t', f);
          break;
        case 'br':
        case 'cr':
          add('\n', f);
          break;
        case 'noBreakHyphen':
          add('-', f);
          break;
        default:
          walk(el, f);
      }
    }
  };
  walk(p, {});
  const text = runs.map((r) => r.text).join('');
  const tidy = normalizeRuns(runs);
  const align = paragraphAlign(p);
  return { text, ...(tidy && { runs: tidy }), ...(align && { align }) };
}
