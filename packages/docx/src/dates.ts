// Finds the date a draft carries in its own text ("made on 15 March 2026", "dated as of March 15, 2026",
// "Draft 3/15/26"), for placing it on a project's timeline. Pure text work: no DOM or Node APIs.
//
// Only the opening of the document is read (FIRST_PARAGRAPHS): that's where agreements state their date and where
// drafts carry a draft stamp. A date beside a cue ("dated", "made on", "as of", "draft", "date:") wins over a bare
// one; among equals the earliest in the text wins. Numeric dates are read month first (US), unless the first number
// can only be a day (over 12).

/** A calendar date, with no time or time zone: `YYYY-MM-DD`. */
export type IsoDate = string;

export interface FoundDate {
  date: IsoDate;
  /** The text it was read from, as written in the document. */
  text: string;
}

const FIRST_PARAGRAPHS = 15;

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = String.raw`(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?`;
const DAY = String.raw`(\d{1,2})(?:st|nd|rd|th)?`;
const YEAR = String.raw`(\d{4})`;

const FORMS: { re: RegExp; read: (m: RegExpExecArray) => [number, number, number] | null }[] = [
  // 15 March 2026 · 15th March, 2026 · 15th day of March, 2026
  { re: new RegExp(String.raw`\b${DAY}\s+(?:day\s+of\s+)?${MONTH},?\s+${YEAR}\b`, 'gi'), read: (m) => [+m[3]!, month(m[2]!), +m[1]!] },
  // March 15, 2026 · Mar. 15th 2026
  { re: new RegExp(String.raw`\b${MONTH}\s+${DAY},?\s+${YEAR}\b`, 'gi'), read: (m) => [+m[3]!, month(m[1]!), +m[2]!] },
  // 2026-03-15
  { re: /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g, read: (m) => [+m[1]!, +m[2]!, +m[3]!] },
  // 3/15/2026 · 03.15.26 · 15/3/2026 (a first number over 12 is a day)
  {
    re: /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})\b/g,
    read: (m) => {
      const a = +m[1]!;
      const b = +m[2]!;
      const y = m[3]!.length === 2 ? 2000 + +m[3]! : +m[3]!;
      return a > 12 ? [y, b, a] : [y, a, b];
    },
  },
];

const CUE = /\b(dated|date[d:]?|made(?:\s+and\s+entered\s+into)?(?:\s+(?:on|as\s+of))|as\s+of|effective(?:\s+as\s+of)?|draft|revised|version)\b[^.;]{0,40}$/i;

function month(name: string): number {
  const n = name.toLowerCase().replace('.', '');
  return MONTHS.findIndex((m) => m.startsWith(n.slice(0, 3))) + 1;
}

function valid(y: number, m: number, d: number): boolean {
  if (y < 1950 || y > 2200 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

const iso = (y: number, m: number, d: number): IsoDate => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** The date the document gives itself near its start, or null if it gives none. */
export function findDocumentDate(paragraphs: readonly { text: string }[]): FoundDate | null {
  let best: (FoundDate & { cued: boolean }) | null = null;
  for (const p of paragraphs.slice(0, FIRST_PARAGRAPHS)) {
    const hits: { at: number; found: FoundDate }[] = [];
    for (const form of FORMS) {
      form.re.lastIndex = 0;
      for (let m = form.re.exec(p.text); m; m = form.re.exec(p.text)) {
        const ymd = form.read(m);
        if (ymd && valid(...ymd)) hits.push({ at: m.index, found: { date: iso(...ymd), text: m[0] } });
      }
    }
    // In reading order, and one date per place (a day-first and a month-first form can match the same words).
    hits.sort((a, b) => a.at - b.at);
    let lastEnd = -1;
    for (const { at, found } of hits) {
      if (at < lastEnd) continue;
      lastEnd = at + found.text.length;
      const cued = CUE.test(p.text.slice(Math.max(0, at - 60), at));
      if (!best || (cued && !best.cued)) best = { ...found, cued };
    }
  }
  return best ? { date: best.date, text: best.text } : null;
}
