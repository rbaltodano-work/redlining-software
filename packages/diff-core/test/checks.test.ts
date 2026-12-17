import { describe, expect, it } from 'vitest';
import { findBlanks } from '../src/index.ts';

const paras = (...texts: string[]) => texts.map((text) => ({ text }));
const found = (...texts: string[]) => findBlanks(paras(...texts)).map((s) => s.text);

describe('findBlanks', () => {
  it('finds bullet and empty brackets', () => {
    expect(found('The Rent is £[●] a year.', 'Start date: [•]. Break: [ ].')).toEqual(['[●]', '[•]', '[ ]']);
  });

  it('finds lines and dots, bracketed or bare', () => {
    expect(found('Signed ________ on [____] at [...].')).toEqual(['________', '[____]', '[...]']);
  });

  it('finds notes to insert and placeholders in capitals', () => {
    expect(found('Paid to [insert account details] by [TBC].', 'Between [LANDLORD NAME] and [TENANT].')).toEqual([
      '[insert account details]',
      '[TBC]',
      '[LANDLORD NAME]',
      '[TENANT]',
    ]);
  });

  it('leaves ordinary brackets and short underscores alone', () => {
    expect(found('As defined in clause 3[a], the [Tenant] may [at its option] use file_name.')).toEqual([]);
  });

  it('says where each one is', () => {
    expect(findBlanks(paras('No blanks here.', 'Rent: [●].'))).toEqual([{ paragraph: 1, start: 6, end: 9, text: '[●]' }]);
  });
});
