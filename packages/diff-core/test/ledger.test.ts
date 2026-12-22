import { describe, expect, it } from 'vitest';
import { clauseLedger, compareDocuments, whatStuck, type DocumentText } from '../src/index.ts';

const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });
const ledger = (...drafts: string[][]) => {
  const docs = drafts.map((d) => doc(...d));
  return clauseLedger(docs, docs.slice(1).map((d, i) => compareDocuments(docs[i]!, d)));
};
/** A row's cells as text, the wording that stands in capitals' place marked with *. */
const show = (row: ReturnType<typeof ledger>['rows'][number] | undefined, drafts: number) =>
  Array.from({ length: drafts }, (_, i) => {
    const c = row?.cells[i];
    return c ? `${c.state}: ${c.lines.map((l) => (l.stands ? '*' : '') + l.text).join(' | ')}` : '';
  });

const TERM = (n: string) => `2. Term. The lease runs for ${n} months from the start date.`;
const RENT = (n: string) => `3. Rent. The tenant shall pay rent of ${n} per month in advance.`;
const USE = '4. Use. The tenant shall use the equipment only in its own business.';
const CARE = (tail = '') => `5. Care. The owner shall keep the equipment in good working order at its own cost${tail}.`;

describe('clauseLedger', () => {
  it('is empty with one draft, or none changed', () => {
    expect(ledger([USE]).rows).toEqual([]);
    expect(ledger([USE, CARE()], [USE, CARE()])).toMatchObject({ rows: [], unchanged: 2, numbered: true, wordless: 0 });
  });

  it('gives a figure in each draft that changed it, only the latest standing', () => {
    const l = ledger([RENT('$4,500'), USE], [RENT('$4,200'), USE], [RENT('$4,200'), USE], [RENT('$4,350'), USE]);
    expect(l.rows).toHaveLength(1);
    expect(l.rows[0]).toMatchObject({ clause: '3. Rent', paragraph: 0 });
    expect(show(l.rows[0], 4)).toEqual(['first: $4,500', 'edited: $4,200', '', 'edited: *$4,350']);
    expect(l.unchanged).toBe(1);
  });

  it('keeps an earlier addition standing when a later draft changes something else', () => {
    const l = ledger([CARE()], [CARE(', except for damage caused by misuse')], [CARE(', except for damage caused by misuse').replace('shall keep', 'shall, acting reasonably, keep')]);
    expect(show(l.rows[0], 3)).toEqual(['', 'edited: *except for damage caused by misuse', 'edited: *acting reasonably']);
    expect(l.rows[0]!.cells[1]!.lines[0]!.kind).toBe('added');
  });

  it('no longer stands once a later draft takes the words out', () => {
    const l = ledger([CARE()], [CARE(', except for damage caused by misuse')], [CARE()]);
    expect(show(l.rows[0], 3)).toEqual(['', 'edited: except for damage caused by misuse', 'edited: *except for damage caused by misuse']);
    expect(l.rows[0]!.cells[2]).toMatchObject({ lines: [{ kind: 'dropped' }], undoes: { draft: 1, back: false } });
  });

  it('says which draft a wording put back is from', () => {
    const l = ledger([RENT('$4,500')], [RENT('$9,000')], [RENT('$4,500')]);
    expect(show(l.rows[0], 3)).toEqual(['first: $4,500', 'edited: $9,000', 'edited: *$4,500']);
    expect(l.rows[0]!.cells[2]!.undoes).toEqual({ draft: 0, back: true, partly: false });
  });

  it('does not call a counter-offer an undoing', () => {
    const l = ledger([RENT('$4,500')], [RENT('$4,900')], [RENT('$4,700')]);
    expect(l.rows[0]!.cells[2]!.undoes).toBeUndefined();
  });

  it('gives a figure that came with new words as those words', () => {
    const cap = ' No claim may exceed twelve months of rent.';
    const l = ledger([USE], [USE + cap], [USE]);
    expect(show(l.rows[0], 3)).toEqual(['', 'edited: No claim may exceed twelve months of rent.', 'edited: *No claim may exceed twelve months of rent.']);
    expect(l.rows[0]!.cells.map((c) => c?.lines[0]?.kind)).toEqual([undefined, 'added', 'dropped']);
  });

  it('counts the edits it does not show', () => {
    const l = ledger(
      ['6. Notice. Every notice must be written and delivered by hand to the office of the owner.'],
      ['6. Notice. Every notice must be typed and delivered by courier to the office of the owner.'],
    );
    expect(show(l.rows[0], 2)).toEqual(['first: written', 'edited: *typed']);
    expect(l.rows[0]!.cells[1]!.more).toBe(1);
  });

  it('shows the longest edit of several, not the first', () => {
    const l = ledger([USE], [USE.replace('4. Use.', '4. Use of it.').replace('only in its own business', 'only in its own business and at its own expense')]);
    expect(show(l.rows[0], 2)).toEqual(['', 'edited: *and at its own expense']);
    expect(l.rows[0]!.cells[1]!.more).toBe(1);
  });

  it('puts a clause taken out where it used to be', () => {
    const l = ledger([TERM('12'), USE, CARE()], [TERM('24'), CARE(', except misuse')]);
    expect(l.rows.map((r) => r.clause)).toEqual(['2. Term', '4. Use', '5. Care']);
    expect(l.rows[1]).toMatchObject({ paragraph: null });
    expect(l.rows[1]!.cells[1]).toMatchObject({ state: 'removed', lines: [{ stands: true }] });
  });

  it('keeps a clause taken out and put back on one row', () => {
    const l = ledger([TERM('12'), USE, CARE()], [TERM('12'), CARE()], [TERM('12'), USE, CARE()]);
    expect(l.rows).toHaveLength(1);
    expect(l.rows[0]).toMatchObject({ clause: '4. Use', paragraph: 1 });
    expect(l.rows[0]!.cells.map((c) => c?.state)).toEqual([undefined, 'removed', 'restored']);
    expect(l.rows[0]!.cells[1]!.lines[0]!.stands).toBe(false);
  });

  it('shows a new clause, and what became of it', () => {
    const early = (n: string) => `7. Early end. The tenant may end the lease by paying a fee of ${n}.`;
    const l = ledger([USE], [USE, early('$300')], [USE, early('$600')]);
    expect(l.rows[0]!.cells.map((c) => c?.state)).toEqual([undefined, 'added', 'edited']);
    expect(l.rows[0]!.cells[2]!.lines).toEqual([{ kind: 'words', text: '$600', was: '$300', stands: true }]);
  });

  it('counts edits that change no words, and shows no row for them', () => {
    const l = ledger([USE, CARE()], [USE.replace('4.', '9.'), CARE()]);
    expect(l).toMatchObject({ rows: [], unchanged: 2, wordless: 1 });
  });

  it('skips a clause number changed along with its words', () => {
    const l = ledger([USE, CARE()], [USE.replace('4.', '9.').replace('its own business', 'its ordinary business'), CARE()]);
    expect(show(l.rows[0], 2)).toEqual(['first: own', 'edited: *ordinary']);
    expect(l.rows[0]!.cells[1]!.more).toBe(0);
  });

  it('counts paragraphs in a draft with no numbered clauses', () => {
    const l = ledger(['The parties agree to meet weekly.', 'Costs are shared.'], ['The parties agree to meet monthly.', 'Costs are shared.']);
    expect(l).toMatchObject({ numbered: false, unchanged: 1 });
    expect(l.rows[0]).toMatchObject({ clause: null, number: 1 });
  });
});

describe('whatStuck', () => {
  const stuck = (...drafts: string[][]) => whatStuck(ledger(...drafts), drafts.length).map((d) => [d.draft, d.changed, d.since.map((x) => x.row.clause)]);

  it('has nothing to say until a draft follows the changes', () => {
    expect(stuck([RENT('$4,500')])).toEqual([]);
    expect(stuck([RENT('$4,500')], [RENT('$4,200')])).toEqual([]);
  });

  it('tells the changes that still stand from those changed since', () => {
    expect(stuck([TERM('36'), RENT('$4,500'), USE], [TERM('48'), RENT('$4,200'), USE], [TERM('48'), RENT('$4,350'), USE], [TERM('48'), RENT('$4,350'), USE])).toEqual([
      [1, 2, ['3. Rent']],
      [2, 1, []],
    ]);
  });

  it('counts a change put back, and a clause taken out again, as not standing', () => {
    expect(stuck([RENT('$4,500'), USE], [RENT('$4,900'), USE, CARE()], [RENT('$4,500'), USE])).toEqual([[1, 2, ['3. Rent', '5. Care']]]);
  });

  it('counts a clause taken out as standing until it is put back', () => {
    expect(stuck([RENT('$4,500'), USE], [RENT('$4,500')], [RENT('$4,500')])).toEqual([[1, 1, []]]);
    expect(stuck([RENT('$4,500'), USE], [RENT('$4,500')], [RENT('$4,500'), USE])).toEqual([[1, 1, ['4. Use']]]);
  });
});
