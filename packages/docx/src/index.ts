// Reads the body text of a Word (.docx) file into paragraphs for the diff engine.
// Uses fflate (unzip) and @xmldom/xmldom (XML) rather than browser APIs, so it also runs in Node and React Native.
//
// Known gaps (see docs/decisions.md): automatic list numbering ("1.", "(a)") is not in the text yet,
// headers, footers, footnotes and comments are skipped, and existing tracked changes are read as if accepted.

import type { DocumentText, Paragraph } from '@redline/diff-core';
import { DOMParser, type Element, type Node } from '@xmldom/xmldom';
import { strFromU8, unzipSync } from 'fflate';

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const ELEMENT_NODE = 1;

/** A file that can't be read as a Word document. `message` is written for the user. */
export class DocxReadError extends Error {
  override name = 'DocxReadError';
}

export function readDocx(bytes: Uint8Array): DocumentText {
  let xml: string;
  try {
    const files = unzipSync(bytes, { filter: (f) => f.name === 'word/document.xml' });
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
  const all = body.getElementsByTagNameNS(W, 'p');
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (!p) continue;
    const text = paragraphText(p);
    // Blank paragraphs are layout, not content; dropping them keeps spacing edits out of the redline.
    if (text.trim() !== '') paragraphs.push({ text });
  }
  return { paragraphs };
}

/** Text of one w:p, without the text of paragraphs nested inside it (text boxes), which are read on their own. */
function paragraphText(p: Element): string {
  let out = '';
  const walk = (node: Node) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType !== ELEMENT_NODE) continue;
      const el = child as Element;
      if (el.namespaceURI !== W) {
        walk(el);
        continue;
      }
      switch (el.localName) {
        case 'p': // nested paragraph: counted separately
        case 'del': // tracked deletion: read the document as if changes were accepted
        case 'moveFrom':
          break;
        case 't':
          out += el.textContent ?? '';
          break;
        case 'tab':
          out += '\t';
          break;
        case 'br':
        case 'cr':
          out += '\n';
          break;
        case 'noBreakHyphen':
          out += '-';
          break;
        default:
          walk(el);
      }
    }
  };
  walk(p);
  return out;
}
