import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { findDocumentDate, readDocx } from '../src/index.ts';

const doc = (...texts: string[]) => texts.map((text) => ({ text }));

describe('findDocumentDate', () => {
  it('reads the date an agreement is made on', () => {
    expect(findDocumentDate(doc('LEASE', 'This Lease is made on 15 March 2026 between A and B.'))).toEqual({
      date: '2026-03-15',
      text: '15 March 2026',
    });
  });

  it('reads month-first and ordinal forms', () => {
    expect(findDocumentDate(doc('Dated as of March 5th, 2026'))?.date).toBe('2026-03-05');
    expect(findDocumentDate(doc('made this 2nd day of April, 2025'))?.date).toBe('2025-04-02');
    expect(findDocumentDate(doc('Sept. 30 2024'))?.date).toBe('2024-09-30');
  });

  it('reads numeric dates, month first unless the first number can only be a day', () => {
    expect(findDocumentDate(doc('Draft 3/4/2026'))?.date).toBe('2026-03-04');
    expect(findDocumentDate(doc('Draft 25/4/26'))?.date).toBe('2026-04-25');
    expect(findDocumentDate(doc('Version 2026-01-31'))?.date).toBe('2026-01-31');
  });

  it('prefers a date beside a cue to an earlier bare one', () => {
    const found = findDocumentDate(
      doc('Replaces the agreement of 1 January 2020.', 'This Agreement is dated 9 February 2026.'),
    );
    expect(found?.date).toBe('2026-02-09');
  });

  it('takes the first date when none is cued', () => {
    expect(findDocumentDate(doc('Board pack, 12 May 2026', 'Next meeting 1 June 2026'))?.date).toBe('2026-05-12');
  });

  it('ignores impossible dates and text past the opening', () => {
    expect(findDocumentDate(doc('Due 31 February 2026'))).toBeNull();
    const late = [...Array.from({ length: 20 }, (_, i) => `Clause ${i + 1}.`), 'Signed on 1 May 2026.'];
    expect(findDocumentDate(doc(...late))).toBeNull();
  });

  it('returns null with no date at all', () => {
    expect(findDocumentDate(doc('No dates here.', 'Section 12 refers to 3 parties.'))).toBeNull();
  });
});

describe('readDocx saved dates', () => {
  const body =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Text.</w:t></w:r></w:p></w:body></w:document>';
  const core = (created: string, modified: string) =>
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${created}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${modified}</dcterms:modified>` +
    '</cp:coreProperties>';

  it('reads when Word says the file was created and saved', () => {
    const d = readDocx(zipSync({ 'word/document.xml': strToU8(body), 'docProps/core.xml': strToU8(core('2026-03-01T09:00:00Z', '2026-03-14T17:30:00Z')) }));
    expect(d.saved).toEqual({ created: '2026-03-01', modified: '2026-03-14' });
  });

  it('leaves them out when the file has none', () => {
    expect(readDocx(zipSync({ 'word/document.xml': strToU8(body) })).saved).toEqual({});
  });
});
