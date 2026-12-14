// A made-up next draft of a project's latest draft, for trying the tool without a real file: the same text with a
// few edits a negotiation might make (a number changed, a qualifier added, a clause dropped, a clause added). The
// edits are random, so each sample differs. The added wording is invented.
import type { Draft } from './model.ts';

const ADDED = [
  'The parties shall meet in good faith to resolve any dispute arising under this section before taking further action.',
  'Nothing in this section limits either party’s right to seek urgent relief from a court.',
  'Any consent required under this section must not be unreasonably withheld or delayed.',
  'This section survives the expiry or termination of this Agreement.',
];

const QUALIFIERS = [
  [/\bshall\b/, 'shall, acting reasonably,'],
  [/\bmay\b/, 'may, on written notice,'],
  [/\bmust\b/, 'must promptly'],
  [/\ball\b/, 'all reasonable'],
] as const;

const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;
const shuffle = <T,>(items: T[]): T[] => [...items].sort(() => Math.random() - 0.5);

export function sampleRevision(original: Draft, name: string): Draft {
  const texts = original.doc.paragraphs.map((p) => p.text);
  // Only paragraphs with some length: headings and blank lines stay as they are.
  const body = () => shuffle(texts.map((t, i) => (t.trim().length > 60 ? i : -1)).filter((i) => i > 0));

  // A number changed, in up to two paragraphs.
  for (const i of body().filter((i) => /\d/.test(texts[i]!)).slice(0, 2)) {
    texts[i] = texts[i]!.replace(/\d+/, (n) => String(Number(n) + 1 + Math.floor(Math.random() * Math.max(2, Number(n) / 2))));
  }
  // A qualifier added, in up to two others.
  let added = 0;
  for (const i of body()) {
    const q = QUALIFIERS.find(([re]) => re.test(texts[i]!));
    if (!q) continue;
    texts[i] = texts[i]!.replace(q[0], q[1]);
    if (++added === 2) break;
  }
  // A clause dropped and a new one added (where there's enough text to spare one).
  const candidates = body();
  if (candidates.length > 3) texts.splice(candidates[0]!, 1);
  const after = pick(body().length ? body() : [texts.length - 1]);
  texts.splice(after + 1, 0, pick(ADDED));

  const day = new Date(`${original.date.iso}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 7);
  return {
    name,
    doc: { paragraphs: texts.map((text) => ({ text })) },
    layout: original.layout,
    date: { iso: day.toISOString().slice(0, 10), source: 'file' },
    sample: true,
  };
}
