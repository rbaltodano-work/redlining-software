import { describe, expect, it } from 'vitest';
import { compareDocuments, definedTerms, definitionsIn, triageChanges, type DocumentText, type Signal } from '../src/index.ts';

const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
const triage = (a: string[], b: string[]) => triageChanges(compareDocuments(doc(...a), doc(...b)), doc(...b));
const kinds = (signals: Signal[]) => signals.map((s) => s.kind);

const DEFS = '1. Definitions. “Start Date” means the day the goods arrive at the Depot. “Depot” means the buyer’s store at 9 Mill Lane. “Working Day” means a day other than a weekend or public holiday.';
const BODY = [
  '2. Term. The contract runs from the Start Date for twelve (12) months.',
  '3. Price. The buyer shall pay $1,000 per month on the first day of each month.',
  '4. Delivery. The seller shall deliver the goods to the Depot.',
  '5. Notices. A notice given after 5 p.m. takes effect on the next Working Day.',
  '6. Law. The laws of the State of Ohio govern this contract.',
];

describe('definitions', () => {
  it('finds terms defined by “means” and in brackets, with the words that define them', () => {
    const d = definitionsIn('This contract (the “Contract”) is made today. “Goods” means the chairs in Schedule 1. “Site” shall mean the yard.');
    expect([...d.keys()].sort()).toEqual(['Contract', 'Goods', 'Site']);
    expect(d.get('Goods')).toBe('“Goods” means the chairs in Schedule 1. ');
    expect(d.get('Contract')).toBe('This contract (the “Contract”)');
  });

  it('maps each defined term to the paragraph that defines it', () => {
    const terms = definedTerms(['Intro.', DEFS, ...BODY]);
    expect(terms.get('Depot')).toBe(1);
    expect(terms.get('Working Day')).toBe(1);
  });
});

describe('triageChanges', () => {
  it('flags a changed definition and counts the paragraphs that use the term', () => {
    const changed = DEFS.replace('9 Mill Lane', '14 Quay Street');
    const { items } = triage([DEFS, ...BODY], [changed, ...BODY]);
    expect(items[0]!.signals).toContainEqual({ kind: 'definition', term: 'Depot', change: 'changed', uses: 1 });
  });

  it('does not take a date changed beside a bracketed definition for a new meaning', () => {
    const intro = (day: string) => `This contract (the “Contract”) is made on ${day} May 2026 between Ann Lee, a sole trader (“Seller”), and Bob Ray (“Buyer”).`;
    const body = ['1. Goods. Seller sells the chairs to Buyer under this Contract.'];
    const { items } = triage([intro('1'), ...body], [intro('15'), ...body]);
    expect(items[0]!.signals.filter((s) => s.kind === 'definition')).toEqual([]);
    expect(kinds(items[0]!.signals)).toContain('time');
  });

  it('flags a bracketed definition whose words changed', () => {
    const intro = (who: string) => `This contract is made between Ann Lee, ${who} (“Seller”), and Bob Ray (“Buyer”).`;
    const body = ['1. Goods. Seller sells the chairs to Buyer.'];
    const { items } = triage([intro('a sole trader'), ...body], [intro('a limited company'), ...body]);
    expect(items[0]!.signals).toContainEqual({ kind: 'definition', term: 'Seller', change: 'changed', uses: 1 });
  });

  it('flags a definition taken out while the term is still used', () => {
    const without = DEFS.replace(' “Working Day” means a day other than a weekend or public holiday.', '');
    const { items } = triage([DEFS, ...BODY], [without, ...BODY]);
    expect(items[0]!.signals).toContainEqual({ kind: 'definition', term: 'Working Day', change: 'removed', uses: 1 });
  });

  it('names a defined term a change brings into a clause, and where it is defined', () => {
    const price = BODY[1]!.replace('first day', 'third Working Day');
    const { items } = triage([DEFS, ...BODY], [DEFS, BODY[0]!, price, ...BODY.slice(2)]);
    expect(items[0]!.signals).toContainEqual({ kind: 'term', term: 'Working Day', definedIn: '1. Definitions' });
    expect(kinds(items[0]!.signals)).toContain('time');
  });

  it('spots money, time, risk and a loosened obligation', () => {
    const { items } = triage(
      [DEFS, ...BODY],
      [
        DEFS,
        '2. Term. The contract runs from the Start Date for twenty-four (24) months.',
        '3. Price. The buyer shall pay $1,250 per month on the first day of each month.',
        '4. Delivery. The seller may deliver the goods to the Depot.',
        BODY[3]!,
        '6. Law. The laws of the State of Ohio govern this contract, and the seller is not liable for late delivery.',
      ],
    );
    const by = (clause: string) => kinds(items.find((i) => i.summary.clause === clause)!.signals);
    expect(by('2. Term')).toEqual(['time']);
    expect(by('3. Price')).toEqual(['money']);
    expect(by('4. Delivery')).toEqual(['modal']);
    expect(items.find((i) => i.summary.clause === '4. Delivery')!.signals[0]).toEqual({ kind: 'modal', from: 'shall', to: 'may' });
    expect(by('6. Law')).toEqual(['risk']);
  });

  it('puts the weightiest first and sets apart edits that change no words', () => {
    const { items, quiet } = triage(
      [DEFS, ...BODY],
      [
        DEFS.replace('9 Mill Lane', '14 Quay Street'),
        BODY[0]!.replace('twelve', 'Twelve'),
        BODY[1]!,
        '4. Delivery. The seller shall deliver the goods to the Depot by van.',
        ...BODY.slice(3),
      ],
    );
    expect(items[0]!.summary.clause).toBe('1. Definitions');
    expect(items.at(-1)!.summary.clause).toBe('4. Delivery');
    expect(quiet.map((s) => s.clause)).toEqual(['2. Term']);
  });

  it('says nothing about a term used everywhere already', () => {
    const parties = 'This contract (the “Contract”) is between Ann (“Seller”) and Bob (“Buyer”).';
    const body = ['1. Goods. Seller sells and Buyer buys the chairs under this Contract.', '2. Price. Buyer pays Seller $10 under this Contract.', '3. Risk. Risk passes to Buyer on delivery.'];
    const { items } = triage([parties, ...body], [parties, ...body, '4. Returns. Buyer may return a chair to Seller within this Contract’s first week.']);
    expect(items[0]!.signals.filter((s) => s.kind === 'term')).toEqual([]);
  });
});
