// Writes a draft as a clean Word (.docx) file (writeDocx), or a redline as one with real tracked changes (writeRedlineDocx): insertions are w:ins and deletions w:del, so
// the reader can accept or reject each one in Word. The text is the revised draft's, with what the original had and
// the revised doesn't struck through. Page size, margins, body font and paragraph spacing come from the revised draft.
//
// Pure: builds the XML as strings and zips it with fflate, so it runs in the browser, Node and React Native.
// Character formatting is written as each run's own, and automatic numbers as the text they were read as. The draft's
// comments go along, replies and all (comments.ts). Not reproduced (the reader doesn't keep them yet): indents, tables,
// headers and footers.

import { runsOf, type Align, type Block, type DocumentText, type Redline, type Segment, type SegmentKind, type TextRun } from '@redline/diff-core';
import { strToU8, zipSync } from 'fflate';
import { CommentWriter } from './comments.ts';
import { attr, xmlText } from './escape.ts';
import type { DocFont, PageSetup, ParagraphSpacing } from './index.ts';

export interface DocxOptions {
  /** The (revised) draft's page, font and spacing. A4 with 1-inch margins and Times New Roman 12pt when missing. */
  page?: PageSetup;
  font?: DocFont;
  spacing?: ParagraphSpacing;
  /** Shown in Word as the file's author, and as who made each tracked change. */
  author: string;
  /** When the file, and each tracked change, was made, as Word shows it. */
  date: Date;
  /** For a redline: the revised draft, whose comments go into the file. */
  revised?: DocumentText;
  /** The document's title (File › Info in Word). */
  title?: string;
}

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DEFAULT_PAGE: PageSetup = { widthPt: 595.3, heightPt: 841.9, marginPt: { top: 72, right: 72, bottom: 72, left: 72 } };

export function writeRedlineDocx(redline: Redline, options: DocxOptions): Uint8Array {
  let id = 0;
  const mark = () => `w:id="${++id}" w:author="${attr(options.author)}" w:date="${wordDate(options.date)}"`;
  const comments = new CommentWriter(options.revised);
  return packageDocx(redline.blocks.map((b) => paragraph(b, mark, comments)).join(''), options, comments);
}

/** A draft on its own, as it reads, with nothing tracked or marked. */
export function writeDocx(doc: DocumentText, options: DocxOptions): Uint8Array {
  const comments = new CommentWriter(doc);
  const body = doc.paragraphs.map((p, i) => `<w:p>${pPr(p.align)}${content([{ ...p, kind: 'equal' }], NO_MARK, comments, i)}</w:p>`).join('');
  return packageDocx(body, options, comments);
}

function packageDocx(body: string, options: DocxOptions, comments: CommentWriter): Uint8Array {
  const commented = Object.keys(comments.parts).length > 0;
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(contentTypes(commented)),
    '_rels/.rels': strToU8(ROOT_RELS),
    'word/_rels/document.xml.rels': strToU8(documentRels(commented)),
    'word/document.xml': strToU8(documentXml(body, options)),
    'word/styles.xml': strToU8(stylesXml(options.font ?? {}, options.spacing ?? {})),
    'docProps/core.xml': strToU8(coreXml(options)),
  };
  for (const [name, xml] of Object.entries(comments.parts)) files[name] = strToU8(xml);
  return zipSync(files);
}

function documentXml(body: string, o: DocxOptions): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<w:document xmlns:w="${W_NS}"><w:body>${body}${sectPr(o.page ?? DEFAULT_PAGE)}</w:body></w:document>`
  );
}

/** One paragraph. A whole added or removed paragraph also marks its paragraph mark, so accepting or rejecting it in
 * Word takes the paragraph break with it rather than leaving an empty paragraph. */
function paragraph(block: Block, mark: () => string, comments: CommentWriter): string {
  switch (block.kind) {
    case 'equal':
      return `<w:p>${pPr(block.align)}${content([{ ...block, kind: 'equal' }], mark, comments, block.revisedIndex)}</w:p>`;
    case 'insert':
      return `<w:p>${pPr(block.align, `<w:ins ${mark()}/>`)}${content([{ ...block, kind: 'insert' }], mark, comments, block.revisedIndex)}</w:p>`;
    case 'delete':
      return `<w:p>${pPr(block.align, `<w:del ${mark()}/>`)}${runs('delete', block, mark)}</w:p>`;
    case 'modify':
      return `<w:p>${pPr(block.align)}${content(block.segments, mark, comments, block.revisedIndex)}</w:p>`;
  }
}

const NO_MARK = () => '';

/** A paragraph's segments, cut where comments begin and end in the revised draft's text (what is deleted isn't in it). */
function content(segments: Segment[], mark: () => string, comments: CommentWriter, paragraph: number): string {
  const cuts = comments.cuts(paragraph);
  let out = '';
  let at = 0;
  // Marks are written once, before the text after them; those at the end, after it all.
  const pass = (to: number) => {
    for (; cuts.length && cuts[0]! <= to; cuts.shift()) out += comments.marksAt(paragraph, cuts[0]!);
  };
  for (const s of segments) {
    if (s.kind === 'delete') {
      out += runs(s.kind, s, mark);
      continue;
    }
    let from = 0;
    while (from < s.text.length) {
      pass(at);
      const to = Math.min(s.text.length, from + (cuts[0] ?? Infinity) - at);
      out += runs(s.kind, from === 0 && to === s.text.length ? s : { text: s.text.slice(from, to), runs: sliceRuns(runsOf(s), from, to) }, mark);
      at += to - from;
      from = to;
    }
  }
  pass(Infinity);
  return out;
}

/** Characters [start, end) of formatted runs. */
function sliceRuns(list: TextRun[], start: number, end: number): TextRun[] {
  const out: TextRun[] = [];
  let at = 0;
  for (const r of list) {
    const text = r.text.slice(Math.max(0, start - at), Math.max(0, end - at));
    if (text) out.push({ ...r, text });
    at += r.text.length;
  }
  return out;
}

/** Text as Word runs, wrapped in w:ins or w:del when it changed. */
function runs(kind: SegmentKind, part: { text: string; runs?: TextRun[] }, mark: () => string): string {
  if (part.text === '') return '';
  const out = textRuns(part, kind === 'delete' ? 'w:delText' : 'w:t');
  if (kind === 'insert') return `<w:ins ${mark()}>${out}</w:ins>`;
  if (kind === 'delete') return `<w:del ${mark()}>${out}</w:del>`;
  return out;
}

/** Text as Word runs, one per formatting. Tabs and line breaks become Word's own elements. */
function textRuns(part: { text: string; runs?: TextRun[] }, tag: 'w:t' | 'w:delText'): string {
  return (part.runs ?? [{ text: part.text }])
    .map((r) => {
      let inner = '';
      for (const piece of r.text.split(/(\t|\r?\n)/)) {
        if (piece === '') continue;
        if (piece === '\t') inner += '<w:tab/>';
        else if (piece === '\n' || piece === '\r\n') inner += '<w:br/>';
        else inner += `<${tag} xml:space="preserve">${xmlText(piece)}</${tag}>`;
      }
      return inner ? `<w:r>${runProps(r)}${inner}</w:r>` : '';
    })
    .join('');
}

const JC: Record<Align, string> = { center: 'center', right: 'right', justify: 'both' };
/** A paragraph's properties: its alignment (w:jc), and the paragraph mark's change (in w:rPr, which comes after). */
const pPr = (align: Align | undefined, markChange = '') =>
  align || markChange ? `<w:pPr>${align ? `<w:jc w:val="${JC[align]}"/>` : ''}${markChange ? `<w:rPr>${markChange}</w:rPr>` : ''}</w:pPr>` : '';

/** A run's properties, in the order Word's schema wants them: font, bold, italic, struck, colour, size, underline. */
function runProps(r: TextRun): string {
  let p = '';
  if (r.font) p += `<w:rFonts w:ascii="${attr(r.font)}" w:hAnsi="${attr(r.font)}" w:cs="${attr(r.font)}"/>`;
  if (r.bold) p += '<w:b/>';
  if (r.italic) p += '<w:i/>';
  if (r.strike) p += '<w:strike/>';
  if (r.color) p += `<w:color w:val="${attr(r.color)}"/>`;
  if (r.sizePt) p += `<w:sz w:val="${Math.round(r.sizePt * 2)}"/><w:szCs w:val="${Math.round(r.sizePt * 2)}"/>`;
  if (r.underline) p += '<w:u w:val="single"/>';
  return p ? `<w:rPr>${p}</w:rPr>` : '';
}

const twips = (pt: number) => Math.round(pt * 20);

function sectPr(page: PageSetup): string {
  const m = page.marginPt;
  return (
    `<w:sectPr><w:pgSz w:w="${twips(page.widthPt)}" w:h="${twips(page.heightPt)}"/>` +
    `<w:pgMar w:top="${twips(m.top)}" w:right="${twips(m.right)}" w:bottom="${twips(m.bottom)}" w:left="${twips(m.left)}"` +
    ' w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>'
  );
}

function stylesXml(font: DocFont, spacing: ParagraphSpacing): string {
  const family = attr(font.family ?? 'Times New Roman');
  const size = Math.round((font.sizePt ?? 12) * 2);
  let space = `<w:spacing w:before="0" w:after="${twips(spacing.afterPt ?? 0)}"`;
  if (spacing.lineExactPt) space += ` w:line="${twips(spacing.lineExactPt)}" w:lineRule="exact"`;
  else space += ` w:line="${Math.round((spacing.lineMultiple ?? 1) * 240)}" w:lineRule="auto"`;
  space += '/>';
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<w:styles xmlns:w="${W_NS}"><w:docDefaults>` +
    `<w:rPrDefault><w:rPr><w:rFonts w:ascii="${family}" w:hAnsi="${family}" w:cs="${family}" w:eastAsia="${family}"/>` +
    `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:rPrDefault>` +
    `<w:pPrDefault><w:pPr>${space}</w:pPr></w:pPrDefault></w:docDefaults>` +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="CommentText"><w:name w:val="annotation text"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>' +
    '<w:style w:type="character" w:styleId="CommentReference"><w:name w:val="annotation reference"/><w:rPr><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:style>' +
    '</w:styles>'
  );
}

function coreXml(o: DocxOptions): string {
  const when = wordDate(o.date);
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"' +
    ' xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/"' +
    ' xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    (o.title ? `<dc:title>${xmlText(o.title)}</dc:title>` : '') +
    `<dc:creator>${xmlText(o.author)}</dc:creator>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${when}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${when}</dcterms:modified>` +
    '</cp:coreProperties>'
  );
}

/** Word's dates: UTC, whole seconds. */
const wordDate = (d: Date) => `${d.toISOString().slice(0, 19)}Z`;

const contentTypes = (commented: boolean) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
  (commented
    ? '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>' +
      '<Override PartName="/word/commentsExtended.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml"/>'
    : '') +
  '</Types>';

const ROOT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
  '</Relationships>';

const documentRels = (commented: boolean) =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  (commented
    ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Target="commentsExtended.xml"/>'
    : '') +
  '</Relationships>';
