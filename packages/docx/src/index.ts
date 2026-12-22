// Reads the body text of a Word (.docx) file into paragraphs for the diff engine.
// Uses fflate (unzip) and @xmldom/xmldom (XML) rather than browser APIs, so it also runs in Node and React Native.
//
// Formatting comes from the paragraph's and the run's styles as well as their own (styles.ts); automatic numbers ("1.",
// "(a)") are counted as Word counts them and read as part of the text (numbering.ts); comments are kept on the text they
// are about (comments.ts). Known gaps (see docs/decisions.md): indents, tables as tables, page breaks, headers, footers
// and footnotes are left out, and existing tracked changes are read as if accepted.

import { normalizeRuns, type DocumentText, type Paragraph, type PlacedComment, type TextRun } from '@redline/diff-core';
import { DOMParser, type Element, type Node } from '@xmldom/xmldom';
import { strFromU8, unzipSync } from 'fflate';
import { COMMENT_PARTS, readComments, type CommentBodies } from './comments.ts';
import { Numbering, type Label } from './numbering.ts';
import { Styles, fontOf, keptFormat, readAlign, readNumPr, type RunProps, type ThemeFont } from './styles.ts';
import { ELEMENT_NODE, W, childNS, childrenOf, parseXml } from './xml.ts';

export { findDocumentDate, type FoundDate, type IsoDate } from './dates.ts';
export { writeDocx, writeRedlineDocx, type DocxOptions } from './write.ts';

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

const WANTED = new Set(['word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/theme/theme1.xml', 'docProps/core.xml', ...COMMENT_PARTS]);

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

  const styles = parseXml(files['word/styles.xml']);
  const theme = themeFonts(files);
  const font = readFont(styles, theme);
  const sheet = new Styles(styles, theme);
  const numbering = new Numbering(parseXml(files['word/numbering.xml']), theme, (style) => sheet.numberingOf(style));
  const paragraphs = new BodyReader(sheet, numbering, font, readComments(files)).read(body);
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
function readFont(styles: ReturnType<typeof parseXml>, theme: ThemeFont): DocFont {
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
  const family = fontOf(fonts, theme);
  if (family) font.family = family;
  const halfPoints = Number(size?.getAttributeNS(W, 'val'));
  if (halfPoints > 0) font.sizePt = halfPoints / 2;
  return font;
}

/** Looks theme fonts up in the file's theme: its headings' font (major…) or its body's (minor…). */
function themeFonts(files: Record<string, Uint8Array>): ThemeFont {
  const dom = parseXml(files['word/theme/theme1.xml']);
  const name = (which: string) => {
    const group = dom?.getElementsByTagNameNS(A, which)[0];
    return (group && childNS(group, A, 'latin')?.getAttribute('typeface')) || undefined;
  };
  const major = name('majorFont');
  const minor = name('minorFont');
  return (theme) => (!theme ? undefined : theme.startsWith('major') ? major : minor);
}

const MC = 'http://schemas.openxmlformats.org/markup-compatibility/2006';

/** Reads the body's paragraphs in order, counting its numbered ones and keeping its comments on their text. */
class BodyReader {
  private readonly out: Paragraph[] = [];
  /** Comments whose text has begun and not yet ended. */
  private readonly open = new Set<string>();
  /** Every comment met, and how many paragraphs were kept before it: for one on nothing that is kept. */
  private readonly met = new Map<string, number>();
  private readonly styles: Styles;
  private readonly numbering: Numbering;
  private readonly body: DocFont;
  private readonly comments: CommentBodies;

  constructor(styles: Styles, numbering: Numbering, body: DocFont, comments: CommentBodies) {
    this.styles = styles;
    this.numbering = numbering;
    this.body = body;
    this.comments = comments;
  }

  read(body: Element): Paragraph[] {
    this.visit(body);
    // A comment on a blank paragraph, or on words since taken out: at the end of the paragraph before it.
    const placed = new Set(this.out.flatMap((p) => p.comments?.map((c) => c.id) ?? []));
    for (const [id, kept] of this.met) {
      const p = this.out[Math.max(0, kept - 1)];
      if (placed.has(id) || !p) continue;
      p.comments = [...(p.comments ?? []), { ...this.comments.get(id)!, start: p.text.length, end: p.text.length }];
    }
    return this.out;
  }

  /** Paragraphs in document order: those in tables, content controls and text boxes among them. */
  private visit(parent: Element, inParagraph = false) {
    for (const el of childrenOf(parent)) {
      // A text box is in the file twice, the second time for old versions of Word.
      if (el.namespaceURI === MC && el.localName === 'Fallback' && childNS(parent, MC, 'Choice')) continue;
      // Inside a paragraph, its comments' marks were read with its text.
      if (!inParagraph && el.namespaceURI === W && this.marker(el, null)) continue;
      const isParagraph = el.namespaceURI === W && el.localName === 'p';
      if (isParagraph) this.paragraph(el);
      this.visit(el, inParagraph || isParagraph);
    }
  }

  /** Where a comment's text begins and ends. Between paragraphs `at` is null: the next one begins inside it. */
  private marker(el: Element, at: { pos: () => number; starts: Map<string, number>; pieces: Map<string, [number, number]> } | null): boolean {
    const kind = el.localName;
    if (kind !== 'commentRangeStart' && kind !== 'commentRangeEnd' && kind !== 'commentReference') return false;
    const id = el.getAttributeNS(W, 'id') ?? '';
    // A reply is on the same words as what it answers, and is kept with it.
    if (!this.comments.has(id)) return true;
    if (!this.met.has(id)) this.met.set(id, this.out.length);
    if (kind === 'commentRangeStart') {
      this.open.add(id);
      at?.starts.set(id, at.pos());
    } else if (kind === 'commentRangeEnd') {
      if (this.open.delete(id)) at?.pieces.set(id, [at.starts.get(id) ?? 0, at.pos()]);
    } else if (at && !this.open.has(id) && !at.pieces.has(id) && !this.out.some((p) => p.comments?.some((c) => c.id === id))) {
      // No range: the comment is on a point.
      at.pieces.set(id, [at.pos(), at.pos()]);
    }
    return true;
  }

  /** The number Word shows on a paragraph; counted whether or not the paragraph is kept. */
  private label(pPr: Element | undefined, style: ReturnType<Styles['paragraph']>): Label | undefined {
    const own = readNumPr(pPr);
    const numId = own.numId ?? style.numId;
    if (numId === undefined || numId === '0') return undefined;
    const ilvl =
      own.ilvl ?? (own.numId === undefined && style.numStyle !== undefined ? this.numbering.levelOfStyle(numId, style.numStyle) : undefined) ?? style.ilvl ?? 0;
    return this.numbering.next(numId, ilvl);
  }

  /** One w:p, without the text of paragraphs nested inside it (text boxes), which are read on their own. A run's font,
   * size and colour are left out where they are the body's own, so they don't show as formatting, or as changes
   * between two drafts. */
  private paragraph(p: Element) {
    const pPr = childNS(p, W, 'pPr');
    const style = this.styles.paragraph(childNS(pPr, W, 'pStyle')?.getAttributeNS(W, 'val') || undefined);
    const runs: TextRun[] = [];
    let length = 0;
    const add = (text: string, f: RunProps) => {
      runs.push({ text, ...keptFormat(f, this.body) });
      length += text.length;
    };
    // Comments still open from the paragraph before are on this one from its start.
    const at = { pos: () => length, starts: new Map([...this.open].map((id) => [id, 0] as const)), pieces: new Map<string, [number, number]>() };
    // Text tracked as taken out is not read (the draft is as if its changes were accepted), but a comment may start in it.
    const walk = (node: Node, f: RunProps, removed: boolean) => {
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (child.nodeType !== ELEMENT_NODE) continue;
        const el = child as Element;
        if (el.namespaceURI !== W) {
          walk(el, f, removed);
          continue;
        }
        if (this.marker(el, at)) continue;
        switch (el.localName) {
          case 'p': // nested paragraph: counted separately
          case 'rPr':
          case 'pPr':
            break;
          case 'del':
          case 'moveFrom':
            walk(el, f, true);
            break;
          case 'r':
            walk(el, this.styles.run(style.run, childNS(el, W, 'rPr')), removed);
            break;
          case 't':
            if (!removed) add(el.textContent ?? '', f);
            break;
          case 'tab':
            if (!removed) add('\t', f);
            break;
          case 'br':
          case 'cr':
            if (!removed) add('\n', f);
            break;
          case 'noBreakHyphen':
            if (!removed) add('-', f);
            break;
          default:
            walk(el, f, removed);
        }
      }
    };
    walk(p, style.run, false);

    const blank = runs.every((r) => r.text.trim() === '');
    const markProps = childNS(pPr, W, 'rPr');
    // A paragraph tracked as taken out, mark and all, has no number: Word counts it only until that is accepted.
    const takenOut = blank && (childNS(markProps, W, 'del') ?? childNS(markProps, W, 'moveFrom')) !== undefined;
    const label = takenOut ? undefined : this.label(pPr, style);
    // Blank paragraphs are layout, not content; dropping them keeps spacing edits out of the redline.
    if (blank) return;

    let shift = 0;
    if (label) {
      // A number looks as its paragraph's mark does, with its list level's own formatting; lines through or under the
      // paragraph's text don't reach it.
      const mark = this.styles.run(style.run, markProps);
      runs.unshift({ text: label.text, ...keptFormat({ ...mark, underline: false, strike: false, ...label.run }, this.body) });
      shift = label.text.length;
    }
    const text = runs.map((r) => r.text).join('');
    const tidy = normalizeRuns(runs);
    const align = readAlign(pPr) ?? style.align;
    for (const id of this.open) at.pieces.set(id, [at.starts.get(id) ?? 0, length]);
    const comments: PlacedComment[] = [];
    for (const [id, [start, end]] of at.pieces) {
      // Of a comment over several paragraphs, no empty piece at either end.
      if (start === end && at.starts.has(id) && this.out.some((q) => q.comments?.some((c) => c.id === id))) continue;
      if (start === end && this.open.has(id)) continue;
      // From its first word, it takes the paragraph's number in too.
      comments.push({ ...this.comments.get(id)!, start: start === 0 && end > 0 ? 0 : start + shift, end: end + shift });
    }
    this.out.push({
      text,
      ...(tidy && { runs: tidy }),
      ...(align && align !== 'left' && { align }),
      ...(comments.length > 0 && { comments: comments.sort((x, y) => x.start - y.start || x.end - y.end) }),
    });
  }
}
