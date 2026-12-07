import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DocxReadError, readDocx } from '../src/index.ts';

/** Builds a minimal .docx whose body is the given WordprocessingML. */
function makeDocx(bodyXml: string): Uint8Array {
  const xml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${bodyXml}</w:body></w:document>`;
  return zipSync({ 'word/document.xml': strToU8(xml) });
}

describe('readDocx', () => {
  it('reads paragraphs, joining text split across runs', () => {
    const d = readDocx(
      makeDocx(
        '<w:p><w:r><w:t>The </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>Tenant</w:t></w:r><w:r><w:t xml:space="preserve"> shall pay.</w:t></w:r></w:p>' +
          '<w:p><w:r><w:t>Second.</w:t></w:r></w:p>',
      ),
    );
    expect(d.paragraphs.map((p) => p.text)).toEqual(['The Tenant shall pay.', 'Second.']);
  });

  it('reads table cells and tabs, and drops blank paragraphs', () => {
    const d = readDocx(
      makeDocx(
        '<w:p/>' +
          '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Cell</w:t><w:tab/><w:t>one</w:t></w:r></w:p></w:tc></w:tr></w:tbl>' +
          '<w:p><w:r><w:t xml:space="preserve">   </w:t></w:r></w:p>',
      ),
    );
    expect(d.paragraphs.map((p) => p.text)).toEqual(['Cell\tone']);
  });

  it('reads existing tracked changes as accepted', () => {
    const d = readDocx(
      makeDocx(
        '<w:p><w:r><w:t xml:space="preserve">Rent is </w:t></w:r>' +
          '<w:del w:id="1" w:author="A"><w:r><w:delText>$1,000</w:delText></w:r></w:del>' +
          '<w:ins w:id="2" w:author="A"><w:r><w:t>$1,200</w:t></w:r></w:ins></w:p>',
      ),
    );
    expect(d.paragraphs.map((p) => p.text)).toEqual(['Rent is $1,200']);
  });

  it('rejects files that are not .docx', () => {
    expect(() => readDocx(strToU8('%PDF-1.7 not a zip'))).toThrow(DocxReadError);
    expect(() => readDocx(zipSync({ 'other.xml': strToU8('<a/>') }))).toThrow(DocxReadError);
  });
});
