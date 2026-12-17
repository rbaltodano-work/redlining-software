// Checks on a draft's text, for the editor's draft card: things a drafter means to come back to.

import type { Paragraph } from './index.ts';

/** A spot in a draft: characters [start, end) of one paragraph's text. */
export interface TextSpot {
  /** The paragraph's index in the draft. */
  paragraph: number;
  start: number;
  end: number;
  /** The text found there. */
  text: string;
}

// A blank left to fill in:
//   [●] [•] [*] [ ]            bullet or empty brackets, as in a precedent
//   [____] [...] [……]          brackets around a line or dots
//   ______                     a bare line of three or more underscores
//   [insert ...] [TBC] [TBD]   a drafting note to insert something
//   [LANDLORD NAME]            a placeholder in capitals (two letters or more)
const BLANK =
  /\[\s*[●•*]?\s*\]|\[\s*(?:_+|\.{2,}|…+)\s*\]|_{3,}|\[\s*(?:insert|tbc|tbd|to be confirmed)\b[^\]]*\]|\[[A-Z][A-Z0-9 ,.'’&/-]*[A-Z0-9]\]/giu;
// The capitals case above is matched without regard to case by the flag; this keeps it to capitals.
const CAPITALS = /^\[[A-Z][A-Z0-9 ,.'’&/-]*[A-Z0-9]\]$/u;
const NOTE = /^\[\s*(?:insert|tbc|tbd|to be confirmed)\b/iu;

/** The blanks still to be filled in, in order through the draft. */
export function findBlanks(paragraphs: Paragraph[]): TextSpot[] {
  const out: TextSpot[] = [];
  paragraphs.forEach((p, paragraph) => {
    for (const m of p.text.matchAll(BLANK)) {
      const text = m[0];
      // Letters in brackets count only as a note to insert or a placeholder in capitals: "[a]" or "[Tenant]" don't.
      if (/\p{L}{2,}/u.test(text) && !NOTE.test(text) && !CAPITALS.test(text)) continue;
      out.push({ paragraph, start: m.index, end: m.index + text.length, text });
    }
  });
  return out;
}
