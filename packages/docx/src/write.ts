// Writes a redline as a Word (.docx) file with real tracked changes: insertions are w:ins and deletions w:del, so
// the reader can accept or reject each one in Word. The text is the revised draft's, with what the original had and
// the revised doesn't struck through. Page size, margins, body font and paragraph spacing come from the revised draft.
//
// Pure: builds the XML as strings and zips it with fflate, so it runs in the browser, Node and React Native.
// Bold, italic and underline are written as each run's own formatting. Not reproduced (the reader doesn't keep them
// yet): paragraph formatting, list numbering, headers and footers.

import type { Align, Block, Redline, SegmentKind, TextRun } from '@redline/diff-core';
import { strToU8, zipSync } from 'fflate';
import type { DocFont, PageSetup, ParagraphSpacing } from './index.ts';

export interface RedlineDocxOptions {
  /** The revised draft's page, font and spacing. A4 with 1-inch margins and Times New Roman 12pt when missing. */
  page?: PageSetup;
  font?: DocFont;
  spacing?: ParagraphSpacing;
  /** Shown in Word as who made each change. */
  author: string;
  /** When the changes were made, as Word shows it. */
  date: Date;
  /** The document's title (File › Info in Word). */
  title?: string;
}

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DEFAULT_PAGE: PageSetup = { widthPt: 595.3, heightPt: 841.9, marginPt: { top: 72, right: 72, bottom: 72, left: 72 } };

export function writeRedlineDocx(redline: Redline, options: RedlineDocxOptions): Uint8Array {
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(CONTENT_TYPES),
    '_rels/.rels': strToU8(ROOT_RELS),
    'word/_rels/document.xml.rels': strToU8(DOCUMENT_RELS),
    'word/document.xml': strToU8(documentXml(redline, options)),
    'word/styles.xml': strToU8(stylesXml(options.font ?? {}, options.spacing ?? {})),
    'docProps/core.xml': strToU8(coreXml(options)),
  };
  return zipSync(files);
}

function documentXml(redline: Redline, o: RedlineDocxOptions): string {
  let id = 0;
  const mark = () => `w:id="${++id}" w:author="${attr(o.author)}" w:date="${wordDate(o.date)}"`;
  const body = redline.blocks.map((b) => paragraph(b, mark)).join('');
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    `<w:document xmlns:w="${W_NS}"><w:body>${body}${sectPr(o.page ?? DEFAULT_PAGE)}</w:body></w:document>`
  );
}

/** One paragraph. A whole added or removed paragraph also marks its paragraph mark, so accepting or rejecting it in
 * Word takes the paragraph break with it rather than leaving an empty paragraph. */
function paragraph(block: Block, mark: () => string): string {
  switch (block.kind) {
    case 'equal':
      return `<w:p>${pPr(block.align)}${runs('equal', block, mark)}</w:p>`;
    case 'insert':
      return `<w:p>${pPr(block.align, `<w:ins ${mark()}/>`)}${runs('insert', block, mark)}</w:p>`;
    case 'delete':
      return `<w:p>${pPr(block.align, `<w:del ${mark()}/>`)}${runs('delete', block, mark)}</w:p>`;
    case 'modify':
      return `<w:p>${pPr(block.align)}${block.segments.map((s) => runs(s.kind, s, mark)).join('')}</w:p>`;
  }
}

/** Text as Word runs, one per formatting, wrapped in w:ins or w:del when it changed. Tabs and line breaks become
 * Word's own elements. */
function runs(kind: SegmentKind, part: { text: string; runs?: TextRun[] }, mark: () => string): string {
  if (part.text === '') return '';
  const tag = kind === 'delete' ? 'w:delText' : 'w:t';
  const out = (part.runs ?? [{ text: part.text }])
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
  if (kind === 'insert') return `<w:ins ${mark()}>${out}</w:ins>`;
  if (kind === 'delete') return `<w:del ${mark()}>${out}</w:del>`;
  return out;
}

const JC: Record<Align, string> = { center: 'center', right: 'right', justify: 'both' };
/** A paragraph's properties: its alignment (w:jc), and the paragraph mark's change (in w:rPr, which comes after). */
const pPr = (align: Align | undefined, markChange = '') =>
  align || markChange ? `<w:pPr>${align ? `<w:jc w:val="${JC[align]}"/>` : ''}${markChange ? `<w:rPr>${markChange}</w:rPr>` : ''}</w:pPr>` : '';

/** A run's properties, in the order Word's schema wants them: font, bold, italic, colour, size, underline. */
function runProps(r: TextRun): string {
  let p = '';
  if (r.font) p += `<w:rFonts w:ascii="${attr(r.font)}" w:hAnsi="${attr(r.font)}" w:cs="${attr(r.font)}"/>`;
  if (r.bold) p += '<w:b/>';
  if (r.italic) p += '<w:i/>';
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
    '</w:styles>'
  );
}

function coreXml(o: RedlineDocxOptions): string {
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

// Characters XML 1.0 doesn't allow (control characters other than tab, newline, return) are dropped.
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g;
const xmlText = (s: string) => s.replace(INVALID_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s: string) => xmlText(s).replace(/"/g, '&quot;');

const CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
  '</Types>';

const ROOT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
  '</Relationships>';

const DOCUMENT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  '</Relationships>';
