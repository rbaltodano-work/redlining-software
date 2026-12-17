import { describe, expect, it } from 'vitest';
import {
  compareDocuments,
  mergeDrafts,
  mergeWords,
  noiseOf,
  paragraphHistory,
  provenance,
  reopenedPoints,
  searchHistory,
  summarizeChanges,
  type DocumentText,
} from '../src/index.ts';

// Invented text throughout.
const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
const rounds = (docs: DocumentText[]) => docs.slice(1).map((d, i) => compareDocuments(docs[i]!, d));

const d1 = doc(
  'Rental Agreement',
  '1. Term. The rental runs for twelve (12) months from the start date.',
  '2. Rent. The renter pays $900 per month on the first day of each month.',
  '3. Pets. No animals may be kept at the property.',
);
const d2 = doc(
  'Rental Agreement',
  '1. Term. The rental runs for twenty-four (24) months from the start date.',
  '2. Rent. The renter pays $850 per month on the first day of each month.',
  '3. Pets. No animals may be kept at the property.',
  '4. Parking. One parking space is included in the rent.',
);
const d3 = doc(
  'Rental Agreement',
  '1. Term. The rental runs for twenty-four (24) months from the start date.',
  '2. Rent. The renter pays $850 per month on the first day of each month.',
  '3. Pets. Cats may be kept at the property with the owner’s consent.',
  '4. Parking. One parking space is included in the rent.',
);
const d4 = doc(
  'Rental Agreement',
  '1. Term. The rental runs for twenty-four (24) months from the start date.',
  '2. Rent. The renter pays $900 per month on the first day of each month.',
  '3. Pets. Cats may be kept at the property with the owner’s consent.',
  '4. Parking. One parking space is included in the rent.',
);
const docs = [d1, d2, d3, d4];
const redlines = rounds(docs);

describe('paragraphHistory', () => {
  it('follows a paragraph back through every draft', () => {
    const h = paragraphHistory(docs, redlines, 2);
    expect(h.map((v) => [v.draft, v.change])).toEqual([
      [0, 'first'],
      [1, 'edited'],
      [2, 'same'],
      [3, 'edited'],
    ]);
    expect(h[1]!.text).toContain('$850');
  });

  it('starts at the draft a paragraph was put in', () => {
    const h = paragraphHistory(docs, redlines, 4);
    expect(h.map((v) => [v.draft, v.change])).toEqual([
      [1, 'added'],
      [2, 'same'],
      [3, 'same'],
    ]);
  });
});

describe('provenance', () => {
  it('dates each paragraph’s wording from the last draft to change it', () => {
    const p = provenance(docs, redlines);
    const by = Object.fromEntries(p.map((x) => [x.clause ?? x.text, x]));
    expect(by['Rental Agreement']).toMatchObject({ since: 0, origin: 0, edits: 0 });
    expect(by['1. Term']).toMatchObject({ since: 1, origin: 0, edits: 1 });
    expect(by['2. Rent']).toMatchObject({ since: 3, origin: 0, edits: 2 });
    expect(by['3. Pets']).toMatchObject({ since: 2, edits: 1 });
    expect(by['4. Parking']).toMatchObject({ since: 1, origin: 1, edits: 0 });
  });

  it('passes over edits that changed no words', () => {
    const a = doc('9. Use. The renter’s guests may stay.');
    const b = doc("9. Use. The renter's guests may stay.");
    expect(provenance([a, b], rounds([a, b]))[0]).toMatchObject({ since: 0, edits: 0 });
  });
});

describe('searchHistory', () => {
  it('counts the words in each draft and finds the rounds they came and went', () => {
    const r = searchHistory(docs, redlines, '$850');
    expect(r.counts).toEqual([0, 1, 1, 0]);
    expect(r.hits.map((h) => [h.round, h.kind, h.clause])).toEqual([
      [0, 'added', '2. Rent'],
      [2, 'removed', '2. Rent'],
    ]);
    expect(r.hits[0]!.match).toBe('$850');
  });

  it('ignores case, quotes and spacing', () => {
    const r = searchHistory(docs, redlines, "OWNER'S   consent");
    expect(r.counts).toEqual([0, 0, 1, 1]);
    expect(r.hits).toHaveLength(1);
    expect(r.hits[0]).toMatchObject({ round: 1, kind: 'added', match: 'owner’s consent' });
  });

  it('finds whole paragraphs put in', () => {
    const r = searchHistory(docs, redlines, 'parking space');
    expect(r.hits.map((h) => [h.round, h.kind])).toEqual([[0, 'added']]);
  });

  it('finds nothing for an empty query', () => {
    expect(searchHistory(docs, redlines, '  ').hits).toEqual([]);
  });
});

describe('reopenedPoints', () => {
  it('finds a change that puts back what an earlier round took out', () => {
    const r = reopenedPoints(docs, redlines);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ round: 2, undoes: 0, clause: '2. Rent', restored: '$900', removed: '$850', settled: true });
  });

  it('calls an answer to the round just before unsettled', () => {
    const a = doc('5. Notice. Notice must be given thirty (30) days ahead.');
    const b = doc('5. Notice. Notice must be given sixty (60) days ahead.');
    const r = reopenedPoints([a, b, a], rounds([a, b, a]));
    expect(r).toEqual([expect.objectContaining({ round: 1, undoes: 0, settled: false, restored: 'thirty (30)' })]);
  });

  it('finds a paragraph put back after it was taken out', () => {
    const a = doc('Intro.', '6. Insurance. The renter keeps contents insurance for the full term.', 'End.');
    const b = doc('Intro.', 'End.');
    const r = reopenedPoints([a, b, b, a], rounds([a, b, b, a]));
    expect(r).toEqual([expect.objectContaining({ round: 2, undoes: 0, settled: true, clause: '6. Insurance' })]);
  });

  it('finds a paragraph taken out after it was put in', () => {
    const a = doc('Intro.', 'End.');
    const b = doc('Intro.', '7. Garden. The renter keeps the garden tidy and the lawn mown.', 'End.');
    const r = reopenedPoints([a, b, a], rounds([a, b, a]));
    expect(r).toEqual([expect.objectContaining({ round: 1, undoes: 0, settled: false, removed: expect.stringContaining('Garden') })]);
  });
});

describe('moved paragraphs', () => {
  const a = doc(
    'Heading',
    '1. Term. The rental runs for twelve months from the start date.',
    '2. Rent. The renter pays $900 per month in advance.',
    '3. Pets. No animals may be kept at the property.',
    'Signatures',
  );
  const b = doc(
    'Heading',
    '1. Pets. No animals may be kept at the property.',
    '2. Term. The rental runs for twelve months from the start date.',
    '3. Rent. The renter pays $900 per month in advance.',
    'Signatures',
  );

  it('marks a paragraph moved elsewhere, renumbered, as a move', () => {
    const r = compareDocuments(a, b);
    const ins = r.blocks.find((x) => x.kind === 'insert');
    const del = r.blocks.find((x) => x.kind === 'delete');
    expect(ins && ins.kind === 'insert' && ins.text).toContain('Pets');
    expect(ins && ins.kind === 'insert' && r.blocks[ins.movedFrom!]).toBe(del);
    expect(del && del.kind === 'delete' && r.blocks[del.movedTo!]).toBe(ins);
    // Term and Rent only changed number in place: edits. The moved paragraph's words aren't counted as new.
    expect(r.blocks.filter((x) => x.kind === 'modify')).toHaveLength(2);
    expect(r.stats.wordsInserted).toBe(2);
  });

  it('names the other half in the summary', () => {
    const s = summarizeChanges(compareDocuments(a, b)).filter((x) => x.moved);
    expect(s.map((x) => [x.kind, x.moved!.paragraph])).toEqual([
      ['insert', 4],
      ['delete', 2],
    ]);
  });

  it('leaves a paragraph that only changed number in its place as an edit', () => {
    const r = compareDocuments(doc('Intro.', '4. Rent. The renter pays monthly in advance.'), doc('Intro.', '5. Rent. The renter pays monthly in advance.'));
    expect(r.blocks.map((x) => x.kind)).toEqual(['equal', 'modify']);
  });
});

describe('noiseOf', () => {
  const noise = (x: string, y: string) => noiseOf(compareDocuments(doc(x), doc(y)).blocks[0]!);
  it('names edits that change no words', () => {
    expect(noise('The renter’s duty.', "The renter's duty.")).toBe('quotes');
    expect(noise('The renter pays  rent.', 'The renter pays rent. Twice.')).toBeNull();
    expect(noise('8. Notices. By email.', '9. Notices. By email.')).toBe('numbering');
    expect(noise('The Renter pays.', 'The renter pays.')).toBe('case');
  });
  it('tells formatting from words', () => {
    const r = compareDocuments(
      { paragraphs: [{ text: 'Rent is due.' }] },
      { paragraphs: [{ text: 'Rent is due.', runs: [{ text: 'Rent', bold: true }, { text: ' is due.' }] }] },
    );
    expect(noiseOf(r.blocks[0]!)).toBe('formatting');
    expect(summarizeChanges(r)[0]!.noise).toBe('formatting');
  });
});

describe('mergeWords', () => {
  it('combines edits to different words', () => {
    expect(mergeWords('The renter pays $900 monthly in advance.', 'The renter pays $950 monthly in advance.', 'The renter pays $900 monthly in arrears.')).toBe(
      'The renter pays $950 monthly in arrears.',
    );
  });
  it('takes the same edit once', () => {
    expect(mergeWords('Pay $900 now.', 'Pay $950 now.', 'Pay $950 now.')).toBe('Pay $950 now.');
  });
  it('gives up where the edits meet', () => {
    expect(mergeWords('Pay $900 now.', 'Pay $950 now.', 'Pay $1,000 now.')).toBeNull();
  });
});

describe('mergeDrafts', () => {
  const base = doc('1. Term. Twelve months.', '2. Rent. The renter pays $900 monthly in advance.', '3. Pets. None allowed.', '4. Notices. By post.');
  const ours = doc('1. Term. Twenty-four months.', '2. Rent. The renter pays $950 monthly in advance.', '3. Pets. None allowed.', '4. Notices. By post.', '5. Parking. One space.');
  const theirs = doc('1. Term. Eighteen months.', '2. Rent. The renter pays $900 monthly in arrears.', '4. Notices. By email.');

  it('takes each side’s changes and flags where they clash', () => {
    const m = mergeDrafts(base, ours, theirs);
    expect(m.paragraphs.map((p) => [p.from, p.text])).toEqual([
      ['conflict', '1. Term. Twenty-four months.'],
      ['combined', '2. Rent. The renter pays $950 monthly in arrears.'],
      ['theirs', '4. Notices. By email.'],
      ['ours', '5. Parking. One space.'],
    ]);
    expect(m.conflicts).toBe(1);
    expect(m.paragraphs[0]!.conflict).toEqual({ base: base.paragraphs[0], ours: ours.paragraphs[0], theirs: theirs.paragraphs[0] });
  });

  it('flags a paragraph one side took out and the other edited', () => {
    const m = mergeDrafts(doc('A clause about pets here.'), doc(), doc('A clause about cats here.'));
    expect(m.paragraphs).toEqual([expect.objectContaining({ from: 'conflict', text: '', conflict: expect.objectContaining({ ours: null }) })]);
  });

  it('follows a paragraph one markup moved and the other edited, or both moved', () => {
    const b = doc('1. Term. The rental runs for twelve months from the start.', '2. Rent. The renter pays $900 monthly in advance.', '3. Pets. No animals may be kept here.');
    const x = doc('1. Pets. No animals may be kept here.', '2. Term. The rental runs for twelve months from the start.', '3. Rent. The renter pays $900 monthly in advance.');
    const y = doc('1. Term. The rental runs for twelve months from the start.', '2. Rent. The renter pays $900 monthly in advance.', '3. Pets. No animals except cats may be kept here.');
    const m = mergeDrafts(b, x, y);
    expect(m.conflicts).toBe(0);
    expect(m.paragraphs.map((p) => p.text)).toEqual([
      '1. Pets. No animals except cats may be kept here.',
      '2. Term. The rental runs for twelve months from the start.',
      '3. Rent. The renter pays $900 monthly in advance.',
    ]);
    // Both moved it, one edited it too: once, with the edit.
    const z = doc('1. Pets. No animals except cats may be kept here.', '2. Term. The rental runs for twelve months from the start.', '3. Rent. The renter pays $900 monthly in advance.');
    expect(mergeDrafts(b, x, z).paragraphs.map((p) => p.text)).toEqual(z.paragraphs.map((p) => p.text));
  });

  it('puts in a paragraph both added once', () => {
    const m = mergeDrafts(doc('One.'), doc('One.', 'Two.'), doc('One.', 'Two.'));
    expect(m.paragraphs.map((p) => [p.from, p.text])).toEqual([
      ['base', 'One.'],
      ['both', 'Two.'],
    ]);
  });
});
