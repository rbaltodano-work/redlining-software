import { strToU8, unzipSync, zipSync } from 'fflate';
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

  it('reads the body font from the defaults and the Normal style', () => {
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const styles = (body: string) => strToU8(`<w:styles ${W}>${body}</w:styles>`);
    const base = makeDocx('<w:p><w:r><w:t>x</w:t></w:r></w:p>');
    const withParts = (parts: Record<string, Uint8Array>) => {
      const docXml = unzipSync(base)['word/document.xml']!;
      return zipSync({ 'word/document.xml': docXml, ...parts });
    };

    // Defaults only.
    expect(
      readDocx(
        withParts({
          'word/styles.xml': styles(
            '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>',
          ),
        }),
      ).font,
    ).toEqual({ family: 'Times New Roman', sizePt: 12 });

    // Normal overrides the family; a theme font is looked up in the theme.
    const theme = strToU8(
      '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:fontScheme>' +
        '<a:majorFont><a:latin typeface="Aptos Display"/></a:majorFont><a:minorFont><a:latin typeface="Aptos"/></a:minorFont>' +
        '</a:fontScheme></a:themeElements></a:theme>',
    );
    expect(
      readDocx(
        withParts({
          'word/styles.xml': styles(
            '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:asciiTheme="minorHAnsi"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>' +
              '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:rPr><w:sz w:val="23"/></w:rPr></w:style>',
          ),
          'word/theme/theme1.xml': theme,
        }),
      ).font,
    ).toEqual({ family: 'Aptos', sizePt: 11.5 });

    // No styles part: nothing known.
    expect(readDocx(base).font).toEqual({});
  });

  it('reads the page size, margins and paragraph spacing', () => {
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const body =
      '<w:p><w:r><w:t>x</w:t></w:r></w:p>' +
      // US Letter, 1" sides, a fixed (negative) 0.75" top.
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="-1080" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>';
    const docXml = unzipSync(makeDocx(body))['word/document.xml']!;
    const styles = strToU8(
      `<w:styles ${W}><w:docDefaults><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
        `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:pPr><w:spacing w:line="480" w:lineRule="exact"/></w:pPr></w:style></w:styles>`,
    );
    const d = readDocx(zipSync({ 'word/document.xml': docXml, 'word/styles.xml': styles }));
    expect(d.page).toEqual({ widthPt: 612, heightPt: 792, marginPt: { top: 54, right: 72, bottom: 72, left: 72 } });
    expect(d.spacing).toEqual({ afterPt: 8, lineExactPt: 24 });

    // No section properties or styles: nothing claimed.
    const bare = readDocx(makeDocx('<w:p><w:r><w:t>x</w:t></w:r></w:p>'));
    expect(bare.page).toBeUndefined();
    expect(bare.spacing).toEqual({});
  });

  it('reads a run’s font, size and colour, and a paragraph’s alignment', () => {
    const d = readDocx(
      makeDocx(
        '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>TITLE</w:t></w:r></w:p>' +
          '<w:p><w:pPr><w:jc w:val="both"/></w:pPr>' +
          '<w:r><w:rPr><w:rFonts w:ascii="Arial"/><w:color w:val="1f3864"/><w:sz w:val="21"/></w:rPr><w:t>Rent</w:t></w:r>' +
          '<w:r><w:rPr><w:color w:val="auto"/></w:rPr><w:t xml:space="preserve"> is due.</w:t></w:r></w:p>' +
          '<w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:t>Left.</w:t></w:r></w:p>',
      ),
    );
    expect(d.paragraphs).toEqual([
      { text: 'TITLE', align: 'center' },
      { text: 'Rent is due.', align: 'justify', runs: [{ text: 'Rent', font: 'Arial', sizePt: 10.5, color: '1F3864' }, { text: ' is due.' }] },
      { text: 'Left.' },
    ]);
  });

  it('leaves out a run’s font, size and colour where they are the body’s own', () => {
    const xml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      '<w:p><w:r><w:rPr><w:rFonts w:ascii="Georgia"/><w:color w:val="000000"/><w:sz w:val="24"/></w:rPr><w:t>Plain.</w:t></w:r></w:p>' +
      '</w:body></w:document>';
    const styles =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="Georgia"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>';
    const d = readDocx(zipSync({ 'word/document.xml': strToU8(xml), 'word/styles.xml': strToU8(styles) }));
    expect(d.paragraphs).toEqual([{ text: 'Plain.' }]);
  });

  it('rejects files that are not .docx', () => {
    expect(() => readDocx(strToU8('%PDF-1.7 not a zip'))).toThrow(DocxReadError);
    expect(() => readDocx(zipSync({ 'other.xml': strToU8('<a/>') }))).toThrow(DocxReadError);
  });
});
