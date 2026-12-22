// What Word keeps apart from a paragraph's own text: styles, automatic numbers and comments. Invented text throughout.
import { compareDocuments, type DocumentText } from '@redline/diff-core';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { formatNumber } from '../src/numbering.ts';
import { readDocx, writeDocx, writeRedlineDocx } from '../src/index.ts';

const NS =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"' +
  ' xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml"';
const file = (body: string, parts: Record<string, string> = {}) =>
  zipSync({
    'word/document.xml': strToU8(`<w:document ${NS}><w:body>${body}</w:body></w:document>`),
    ...Object.fromEntries(Object.entries(parts).map(([k, v]) => [`word/${k}.xml`, strToU8(v)])),
  });
const run = (text: string, rPr = '') => `<w:r>${rPr && `<w:rPr>${rPr}</w:rPr>`}<w:t xml:space="preserve">${text}</w:t></w:r>`;
const p = (inner: string, pPr = '') => `<w:p>${pPr && `<w:pPr>${pPr}</w:pPr>`}${inner}</w:p>`;
const styles = (body: string) => `<w:styles ${NS}>${body}</w:styles>`;
const texts = (bytes: Uint8Array) => readDocx(bytes).paragraphs.map((x) => x.text);

describe('styles', () => {
  const sheet = styles(
    '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:pPr><w:jc w:val="both"/></w:pPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading1"><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:color w:val="1f3864"/><w:sz w:val="32"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Heading2"><w:basedOn w:val="Heading1"/><w:pPr><w:jc w:val="left"/></w:pPr><w:rPr><w:sz w:val="22"/><w:color w:val="auto"/></w:rPr></w:style>' +
      '<w:style w:type="character" w:styleId="Strong"><w:rPr><w:b/></w:rPr></w:style>',
  );
  const read = (body: string) => readDocx(file(body, { styles: sheet })).paragraphs;

  it('gives a heading what its style and those under it say', () => {
    expect(read(p(run('AGREEMENT'), '<w:pStyle w:val="Heading1"/>') + p(run('Fees'), '<w:pStyle w:val="Heading2"/>') + p(run('Text.')))).toEqual([
      { text: 'AGREEMENT', align: 'center', runs: [{ text: 'AGREEMENT', bold: true, sizePt: 16, color: '1F3864' }] },
      { text: 'Fees', runs: [{ text: 'Fees', bold: true }] },
      { text: 'Text.', align: 'justify' },
    ]);
  });

  it('lets a run’s own formatting win, and a bold character style in a bold heading turn it off', () => {
    const [h, q] = read(
      p(run('A', '<w:b w:val="0"/>') + run('B', '<w:rStyle w:val="Strong"/>') + run('C'), '<w:pStyle w:val="Heading2"/>') + p(run('Rent', '<w:rStyle w:val="Strong"/>') + run(' is due.')),
    );
    expect(h!.runs).toEqual([{ text: 'AB' }, { text: 'C', bold: true }]);
    expect(q!.runs).toEqual([{ text: 'Rent', bold: true }, { text: ' is due.' }]);
  });

  it('keeps text struck through, and writes it back struck', () => {
    const paragraphs = read(p(run('Keep ') + run('not this', '<w:strike/>') + run(' or ', '<w:strike w:val="0"/>') + run('that', '<w:dstrike/>')));
    expect(paragraphs[0]!.runs).toEqual([{ text: 'Keep ' }, { text: 'not this', strike: true }, { text: ' or ' }, { text: 'that', strike: true }]);
    const again = readDocx(writeDocx({ paragraphs }, { author: 'A', date: new Date() }));
    expect(again.paragraphs).toEqual(paragraphs);
  });

  it('reads a text box once, though Word writes it twice', () => {
    const box = p(run('In the box.'));
    expect(texts(file(p(`${run('Before.')}<w:r><mc:AlternateContent><mc:Choice>${box}</mc:Choice><mc:Fallback>${box}</mc:Fallback></mc:AlternateContent></w:r>`)))).toEqual(['Before.', 'In the box.']);
  });
});

describe('automatic numbers', () => {
  const lvl = (i: number, fmt: string, text: string, more = '') => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/>${more}<w:lvlText w:val="${text}"/></w:lvl>`;
  const numbering = (body: string) => `<w:numbering ${NS}>${body}</w:numbering>`;
  const outline = `<w:abstractNum w:abstractNumId="0">${lvl(0, 'decimal', '%1.')}${lvl(1, 'decimal', '%1.%2')}${lvl(2, 'lowerLetter', '(%3)')}${lvl(3, 'lowerRoman', '(%4)', '<w:suff w:val="space"/>')}</w:abstractNum>`;
  const num = (id: number, abstract = 0, more = '') => `<w:num w:numId="${id}"><w:abstractNumId w:val="${abstract}"/>${more}</w:num>`;
  const at = (level: number, text = 'Text.', id = 1) => p(text && run(text), `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${id}"/></w:numPr>`);
  const labels = (body: string, n: string, s?: string) => texts(file(body, { numbering: numbering(n), ...(s && { styles: s }) })).map((t) => t.replace(/Text\.$/, ''));

  it('counts levels as Word does, each starting again under the one above', () => {
    expect(labels([0, 1, 2, 2, 3, 1, 2, 0, 1].map((l) => at(l)).join(''), outline + num(1))).toEqual(['1.\t', '1.1\t', '(a)\t', '(b)\t', '(i) ', '1.2\t', '(a)\t', '2.\t', '2.1\t']);
  });

  it('counts on through paragraphs between, and through another list of the same definition', () => {
    expect(labels(at(0) + p(run('Between.')) + at(0) + at(0, 'Text.', 2), outline + num(1) + num(2))).toEqual(['1.\t', 'Between.', '2.\t', '3.\t']);
  });

  it('starts a list again where it says so', () => {
    const restart = num(2, 0, '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="5"/></w:lvlOverride>');
    expect(labels(at(0) + at(0) + at(0, 'Text.', 2) + at(0, 'Text.', 2), outline + num(1) + restart)).toEqual(['1.\t', '2.\t', '5.\t', '6.\t']);
  });

  it('numbers through a style, at the level that belongs to it, unless told not to', () => {
    const linked = `<w:abstractNum w:abstractNumId="0">${lvl(0, 'upperRoman', 'Article %1.', '<w:pStyle w:val="Art"/>')}${lvl(1, 'decimal', '%1.%2', '<w:pStyle w:val="Sec"/><w:isLgl/>')}</w:abstractNum>`;
    const sheet = styles(['Art', 'Sec'].map((s) => `<w:style w:type="paragraph" w:styleId="${s}"><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr></w:style>`).join(''));
    const styled = (s: string, more = '') => p(run('Text.'), `<w:pStyle w:val="${s}"/>${more}`);
    expect(labels(styled('Art') + styled('Art') + styled('Sec') + styled('Art', '<w:numPr><w:numId w:val="0"/></w:numPr>') + styled('Sec'), linked + num(1), sheet)).toEqual([
      'Article I.\t', 'Article II.\t', '2.1\t', '', '2.2\t',
    ]);
  });

  it('counts a blank numbered paragraph, but not one tracked as taken out', () => {
    const removed = `<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:rPr><w:del w:id="9" w:author="A"/></w:rPr></w:pPr><w:del w:id="8" w:author="A"><w:r><w:delText>Gone.</w:delText></w:r></w:del></w:p>`;
    expect(labels(at(0) + removed + at(0) + at(0, '') + at(0), outline + num(1))).toEqual(['1.\t', '2.\t', '4.\t']);
  });

  it('shows bullets as bullets, and formats a number as its level says', () => {
    const list = `<w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="\uf0b7"/><w:rPr><w:rFonts w:ascii="Symbol"/></w:rPr></w:lvl>${lvl(1, 'decimal', '%2)').replace('</w:lvl>', '<w:rPr><w:b/></w:rPr></w:lvl>')}</w:abstractNum>`;
    const d = readDocx(file(at(0) + at(1), { numbering: numbering(list + num(1)) }));
    expect(d.paragraphs).toEqual([{ text: '•\tText.' }, { text: '1)\tText.', runs: [{ text: '1)\t', bold: true }, { text: 'Text.' }] }]);
  });

  it('knows Word’s number formats', () => {
    const f = (n: number, format: string) => formatNumber(n, format);
    expect([f(27, 'lowerLetter'), f(28, 'upperLetter'), f(49, 'lowerRoman'), f(7, 'decimalZero')]).toEqual(['aa', 'BB', 'xlix', '07']);
    expect([f(21, 'cardinalText'), f(20, 'ordinalText'), f(12, 'ordinalText'), f(22, 'ordinal'), f(11, 'ordinal')]).toEqual(['Twenty-One', 'Twentieth', 'Twelfth', '22nd', '11th']);
  });
});

describe('comments', () => {
  const start = (id: number) => `<w:commentRangeStart w:id="${id}"/>`;
  const end = (id: number) => `<w:commentRangeEnd w:id="${id}"/><w:r><w:commentReference w:id="${id}"/></w:r>`;
  const comment = (id: number, text: string, para: string, author = 'Avery Example') =>
    `<w:comment w:id="${id}" w:author="${author}" w:initials="AE" w:date="2026-03-02T10:15:00Z">${text.split('|').map((t, i, all) => `<w:p${i === all.length - 1 ? ` w14:paraId="${para}"` : ''}>${run(t)}</w:p>`).join('')}</w:comment>`;
  const comments = (body: string) => `<w:comments ${NS}>${body}</w:comments>`;
  const note = { author: 'Avery Example', initials: 'AE', date: '2026-03-02T10:15:00' };

  it('puts each on its words, with its replies and whether it is resolved', () => {
    const d = readDocx(
      file(p(`${run('Pay in ')}${start(0)}${start(1)}${run('thirty', '<w:b/>')}${run(' days')}${end(0)}${end(1)}${run('.')}`) + p(`${start(2)}${run('Next.')}${end(2)}`), {
        comments: comments(comment(0, 'Ours is forty-five.|See the policy.', '0A') + comment(1, 'Thirty is fine.', '0B', 'Blake Sample') + comment(2, 'Done.', '0C')),
        commentsExtended: `<w15:commentsEx ${NS}><w15:commentEx w15:paraId="0A" w15:done="0"/><w15:commentEx w15:paraId="0B" w15:paraIdParent="0A" w15:done="0"/><w15:commentEx w15:paraId="0C" w15:done="1"/></w15:commentsEx>`,
      }),
    );
    expect(d.paragraphs[0]!.comments).toEqual([
      { id: '0', ...note, text: 'Ours is forty-five.\nSee the policy.', replies: [{ ...note, author: 'Blake Sample', text: 'Thirty is fine.' }], start: 7, end: 18 },
    ]);
    expect(d.paragraphs[1]!.comments).toEqual([{ id: '2', ...note, text: 'Done.', resolved: true, start: 0, end: 5 }]);
  });

  it('keeps one over several paragraphs on each, and one on nothing kept on the paragraph before', () => {
    const d = readDocx(
      file(p(run('One ') + start(0) + run('two.')) + p(run('Three.')) + p(run('Four') + end(0) + run(' five.')) + p(start(1) + end(1)), { comments: comments(comment(0, 'Long.', '0A') + comment(1, 'On a blank line.', '0B')) }),
    );
    expect(d.paragraphs.map((x) => x.comments?.map((c) => [c.id, c.start, c.end]))).toEqual([[['0', 4, 8]], [['0', 0, 6]], [['0', 0, 4], ['1', 10, 10]]]);
  });

  const draft: DocumentText = {
    paragraphs: [
      {
        text: '1.\tFees. $1,200 a month.',
        runs: [{ text: '1.\tFees.', bold: true }, { text: ' $1,200 a month.' }],
        comments: [
          { id: '4', ...note, text: 'Too much & "late"\nTwo lines', start: 3, end: 15, replies: [{ author: 'Blake Sample', initials: 'BS', date: '2026-03-03T09:00:00', text: 'Agreed.' }] },
          { id: '7', ...note, text: 'A point', start: 15, end: 15 },
          { id: '9', ...note, text: 'Over two', resolved: true, start: 18, end: 24 },
        ],
      },
      { text: '2.\tTerm.', comments: [{ id: '9', ...note, text: 'Over two', resolved: true, start: 0, end: 8 }] },
    ],
  };
  const same = (d: DocumentText) =>
    d.paragraphs.map((x) => ({ ...x, ...(x.comments && { comments: x.comments.map(({ id: _id, ...c }) => c).sort((a, b) => a.text.localeCompare(b.text)) }) }));

  it('writes them back with a clean draft', () => {
    const bytes = writeDocx(draft, { author: 'Redline', date: new Date() });
    expect(same(readDocx(bytes))).toEqual(same(draft));
    const files = unzipSync(bytes);
    expect(strFromU8(files['[Content_Types].xml']!)).toContain('/word/comments.xml');
    expect(strFromU8(files['word/_rels/document.xml.rels']!)).toContain('comments.xml');
  });

  it('writes them with a redline too, on the later draft’s words among the tracked changes', () => {
    const before: DocumentText = { paragraphs: [{ text: '1.\tFees. $1,000 each month.' }, { text: 'Taken out whole, every word.' }, { text: '2.\tTerm.' }] };
    const bytes = writeRedlineDocx(compareDocuments(before, draft), { author: 'Redline', date: new Date(), revised: draft });
    expect(same(readDocx(bytes))).toEqual(same(draft));
  });

  it('adds no comment parts to a draft without any', () => {
    expect(Object.keys(unzipSync(writeDocx({ paragraphs: [{ text: 'Plain.' }] }, { author: 'A', date: new Date() })))).not.toContain('word/comments.xml');
  });
});
