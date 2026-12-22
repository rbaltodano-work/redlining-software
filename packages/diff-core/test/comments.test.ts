import { describe, expect, it } from 'vitest';
import { CommentKeeper, addComment, carryComments, clauseLabel, clauseOf, commentsIn, compareDocuments, editComment, gatherComments, noiseOf, type Paragraph } from '../src/index.ts';

// Invented text. A comment's words are marked in it: "Pay in {thirty days}."
const read = (...lines: string[]): Paragraph[] =>
  lines.map((l, i) => {
    const start = l.indexOf('{');
    const text = l.replace(/[{}]/g, '');
    return start < 0 ? { text } : { text, comments: [{ id: String(i + 1), author: 'A', text: `on ${i + 1}`, start, end: l.indexOf('}') - 1 }] };
  });
const show = (ps: Paragraph[]) =>
  ps.map((p) => (p.comments ?? []).reduceRight((t, c) => `${t.slice(0, c.start)}{${t.slice(c.start, c.end)}}${t.slice(c.end)}`, p.text));
const plain = (...lines: string[]): Paragraph[] => lines.map((text) => ({ text }));
const after = (from: Paragraph[], ...to: string[]) => show(carryComments(from, plain(...to)).paragraphs);

describe('comments while the text is edited', () => {
  const draft = read('Pay in {thirty days} of invoice.', 'Notices {in writing}.');

  it('stay on their words when text comes or goes around them', () => {
    expect(after(draft, 'The Client shall pay. Pay in thirty days.', 'A new clause.', 'Notices in writing.')).toEqual(['The Client shall pay. Pay in {thirty days}.', 'A new clause.', 'Notices {in writing}.']);
  });

  it('are on what replaced their words', () => {
    expect(after(draft, 'Pay in forty-five days of invoice.', 'Notices by email.')).toEqual(['Pay in {forty-five days} of invoice.', 'Notices {by email}.']);
  });

  it('stay at the point their words were when those are taken out', () => {
    expect(after(draft, 'Pay in of invoice.', 'Notices in writing.')).toEqual(['Pay in {}of invoice.', 'Notices {in writing}.']);
  });

  it('follow their words into two paragraphs, and back into one', () => {
    const split = carryComments(draft, plain('Pay in thirty', 'days of invoice.', 'Notices in writing.')).paragraphs;
    expect(show(split)).toEqual(['Pay in {thirty}', '{days} of invoice.', 'Notices {in writing}.']);
    expect(commentsIn(split)).toHaveLength(2);
    expect(after(split, 'Pay in thirty days of invoice.', 'Notices in writing.')).toEqual(['Pay in {thirty days} of invoice.', 'Notices {in writing}.']);
  });

  it('go with their paragraph, and come back with it', () => {
    const cut = carryComments(draft, plain('Notices in writing.'));
    expect(show(cut.paragraphs)).toEqual(['Notices {in writing}.']);
    expect(cut.lost).toHaveLength(1);
    const pasted = carryComments(cut.paragraphs, plain('Notices in writing.', 'Pay in thirty days of invoice.'), cut.lost);
    expect(show(pasted.paragraphs)).toEqual(['Notices {in writing}.', 'Pay in {thirty days} of invoice.']);
    expect(pasted.lost).toHaveLength(0);
  });

  it('are where they were once an edit is undone', () => {
    const keeper = new CommentKeeper(draft);
    keeper.update(plain('Pay in of invoice.', 'Notices in writing.'));
    keeper.change((ps) => editComment(ps, '1', (c) => ({ ...c, resolved: true })));
    keeper.update(plain('Pay in thirty days of invoice.', 'Notices in writing.'));
    expect(show(keeper.paragraphs)).toEqual(show(draft));
    expect(commentsIn(keeper.paragraphs)[0]!.comment.resolved).toBe(true);
    keeper.update([]);
    expect(show(keeper.update(plain(...draft.map((p) => p.text))))).toEqual(show(draft));
  });
});

describe('a draft’s comments', () => {
  it('are added, over several paragraphs too, answered and taken away', () => {
    let ps = addComment(plain('One two.', 'Three.', 'Four five.'), { id: '1', author: 'A', text: 'Why?' }, { paragraph: 0, at: 4 }, { paragraph: 2, at: 4 });
    expect(show(ps)).toEqual(['One {two.}', '{Three.}', '{Four} five.']);
    ps = editComment(ps, '1', (c) => ({ ...c, replies: [{ author: 'B', text: 'Because.' }] }));
    expect(commentsIn(ps)).toEqual([{ comment: { id: '1', author: 'A', text: 'Why?', replies: [{ author: 'B', text: 'Because.' }] }, places: [{ paragraph: 0, start: 4, end: 8 }, { paragraph: 1, start: 0, end: 6 }, { paragraph: 2, start: 0, end: 4 }] }]);
    expect(editComment(ps, '1', () => null)).toEqual(plain('One two.', 'Three.', 'Four five.'));
  });

  it('are no change to it', () => {
    const r = compareDocuments({ paragraphs: plain('Pay in thirty days.') }, { paragraphs: read('Pay in {thirty days}.') });
    expect(r.blocks.map((b) => b.kind)).toEqual(['equal']);
  });

  it('of two markups are gathered on their combined text, one in both only once', () => {
    const a = read('Pay in {thirty days}.', 'Notices in writing.');
    const b: Paragraph[] = [a[0]!, { text: 'Notices in writing.', comments: [{ id: '2', author: 'B', text: 'Email?', start: 8, end: 18 }] }];
    const both = gatherComments(plain('Pay in thirty days.', 'Notices in writing.'), [a, b]);
    expect(show(both)).toEqual(['Pay in {thirty days}.', 'Notices {in writing}.']);
    expect(new Set(commentsIn(both).map((c) => c.comment.id)).size).toBe(2);
  });
});

describe('clause numbers as Word shows them', () => {
  it('are told from the text after them', () => {
    const label = (t: string) => clauseLabel(t).trim();
    expect(['2. Term.', '3.1\tPayment', '(a)\tthe rent', '(iv) the tax', 'Article II.\tFees', 'B. Lessee', '•\tone'].map(label)).toEqual(['2.', '3.1', '(a)', '(iv)', 'Article II.', 'B.', '•']);
    expect(['30 days after notice', 'Section 5 applies', 'Rent is due.', '1.5 hours a day'].map(label)).toEqual(['', '', '', '']);
  });

  it('name a clause whose heading is a line of its own', () => {
    expect([clauseOf('2.\tTerm'), clauseOf('3.1\tPayment. Monthly.'), clauseOf('4. pumps and hoses'), clauseOf('400 Harbor Road')]).toEqual(['2. Term', '3.1 Payment', null, null]);
  });

  it('changed, put in or taken out alone, are a change of number only', () => {
    const noise = (a: string, b: string) => noiseOf(compareDocuments({ paragraphs: plain(a) }, { paragraphs: plain(b) }).blocks[0]!);
    expect(noise('(b)\tthe rent is paid', '(c)\tthe rent is paid')).toBe('numbering');
    expect(noise('Term of the lease now', '2.\tTerm of the lease now')).toBe('numbering');
    expect(noise('30 days after notice is given', '60 days after notice is given')).toBeNull();
  });
});
