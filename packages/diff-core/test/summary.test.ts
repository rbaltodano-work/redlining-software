import { describe, expect, it } from 'vitest';
import { compareDocuments, summarizeChanges, type DocumentText } from '../src/index.ts';

const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
const summarize = (a: string[], b: string[]) => summarizeChanges(compareDocuments(doc(...a), doc(...b)));

describe('summarizeChanges', () => {
  it('is empty for identical drafts', () => {
    expect(summarize(['1. Term. One year.'], ['1. Term. One year.'])).toEqual([]);
  });

  it('names the clause and the first words taken out and put in', () => {
    const [s] = summarize(
      ['Intro.', '2. Term. The lease runs for thirty-six (36) months from the start date.'],
      ['Intro.', '2. Term. The lease runs for forty-eight (48) months from the start date.'],
    );
    expect(s).toMatchObject({
      kind: 'modify',
      block: 1,
      paragraph: 2,
      clause: '2. Term',
      removed: 'thirty-six (36)',
      added: 'forty-eight (48)',
    });
  });

  it('keeps symbols attached to an amount', () => {
    const [s] = summarize(
      ['3. Rent. The tenant pays rent of $4,500 per month.'],
      ['3. Rent. The tenant pays rent of $4,200 per month.'],
    );
    expect(s).toMatchObject({ removed: '$4,500', added: '$4,200' });
  });

  it('takes the word after a bare number', () => {
    const [s] = summarize(
      ['This lease is made on 1 March 2026 between the parties.'],
      ['This lease is made on 15 March 2026 between the parties.'],
    );
    expect(s).toMatchObject({ clause: null, removed: '1 March', added: '15 March' });
  });

  it('shows an insertion without its leading comma', () => {
    const [s] = summarize(
      ['8. Repairs. The owner repairs worn parts at its own cost.'],
      ['8. Repairs. The owner repairs worn parts at its own cost, except for damage caused by misuse.'],
    );
    expect(s).toMatchObject({ removed: '', added: 'except for damage caused by misuse' });
  });

  it('summarizes whole added and removed paragraphs by clause and opening words', () => {
    const s = summarize(
      ['1. Term. One year.', '20. Counterparts. This lease may be signed in counterparts.', 'Signatures.'],
      ['1. Term. One year.', 'Signatures.', '15A. Early termination. The tenant may end this lease on notice.'],
    );
    expect(s.map(({ kind, clause, removed, added }) => ({ kind, clause, removed, added }))).toEqual([
      { kind: 'delete', clause: '20. Counterparts', removed: 'This lease may be signed in counterparts.', added: '' },
      { kind: 'insert', clause: '15A. Early termination', removed: '', added: 'The tenant may end this lease on notice.' },
    ]);
  });

  it('cuts long excerpts at a word', () => {
    const long = 'The parties agree that every notice under this lease must be in writing and delivered by hand.';
    const [s] = summarizeChanges(compareDocuments(doc('A.'), doc('A.', long)), { maxLength: 30 });
    expect(s?.added).toBe('The parties agree that every…');
  });
});
