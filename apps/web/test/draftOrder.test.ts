import { describe, expect, it } from 'vitest';
import { fillPlaces, inGivenOrder, inNameOrder, movePlace, NO_DRAFTS, placeInName, withRoom } from '../src/draftOrder.ts';
import { sortDrafts, type Draft, type ProjectDraft } from '../src/model.ts';

const file = (name: string, iso = '2026-03-01') => ({ name, date: { iso, source: 'file' } }) as Draft;
const names = (drafts: (Draft | null)[]) => drafts.map((d) => d?.name ?? null);
const order = (...list: string[]) => names(inNameOrder(list.map((n) => file(n))));
const ids = (drafts: ProjectDraft[]) => drafts.map((d) => d.id);

describe('what a file’s name says', () => {
  it.each([
    ['Lease - Draft 2', 2],
    ['Lease_v3_clean', 3],
    ['Lease Rev. 4', 4],
    ['Lease v2.1', 2.001],
    ['Second draft of lease', 2],
    ['3rd draft', 3],
    ['Lease (2)', 2],
    ['02 - Lease', 2],
    ['Lease original', 0],
    ['Lease FINAL', Infinity],
    ['Lease v4 final', 4],
    ['Lease 2026-03-14', null],
    ['Lease 3-14-26', null],
    ['Harvest 2 Farm', null],
    ['Lease', null],
  ])('%s', (name, number) => expect(placeInName(name).number).toBe(number));

  it('finds a date, either way round', () => {
    expect(placeInName('Lease 2026-03-14').date).toBe('2026-03-14');
    expect(placeInName('20260314 Lease').date).toBe('2026-03-14');
    expect(placeInName('Lease 3.14.26').date).toBe('2026-03-14');
  });
});

describe('the order of files', () => {
  it('is by draft number, as a number', () => {
    expect(order('Lease v10', 'Lease v2', 'Lease v1')).toEqual(['Lease v1', 'Lease v2', 'Lease v10']);
    expect(order('Lease final', 'Lease draft 2', 'Lease original')).toEqual(['Lease original', 'Lease draft 2', 'Lease final']);
  });

  it('takes the one without a number for the first', () => {
    expect(order('Lease v3', 'Lease v2', 'Lease')).toEqual(['Lease', 'Lease v2', 'Lease v3']);
  });

  it('goes by the number over what the drafts are dated', () => {
    expect(names(inNameOrder([file('Draft 2', '2026-01-01'), file('Draft 1', '2026-05-01')]))).toEqual(['Draft 1', 'Draft 2']);
  });

  it('is by the date in the names, else the drafts’ own, else the names', () => {
    expect(order('Lease 3-14-26', 'Lease 12-1-25')).toEqual(['Lease 12-1-25', 'Lease 3-14-26']);
    expect(names(inNameOrder([file('Back from them', '2026-04-01'), file('Sent out', '2026-03-01')]))).toEqual(['Sent out', 'Back from them']);
    expect(order('Lease b', 'Lease a')).toEqual(['Lease a', 'Lease b']);
  });
});

describe('dropping drafts on the new project', () => {
  const [one, two, three] = [file('Draft 1'), file('Draft 2'), file('Draft 3')];

  it('fills the places, and adds more past two', () => {
    expect(names(fillPlaces(NO_DRAFTS, [one], false))).toEqual(['Draft 1', null]);
    expect(names(fillPlaces(NO_DRAFTS, [three, one, two], false))).toEqual(['Draft 1', 'Draft 2', 'Draft 3']);
  });

  it('puts later ones in order with those there', () => {
    expect(names(fillPlaces([two, null], [one], false))).toEqual(['Draft 1', 'Draft 2']);
  });

  it('has a place for each file held over the page, and two at least', () => {
    expect(withRoom(NO_DRAFTS, 1)).toEqual([null, null]);
    expect(withRoom(NO_DRAFTS, 4)).toEqual([null, null, null, null]);
    expect(names(withRoom([one, null], 3))).toEqual(['Draft 1', null, null, null]);
    expect(names(withRoom([one, two], 1))).toEqual(['Draft 1', 'Draft 2', null]);
  });

  it('keeps a place whose draft was taken out', () => {
    expect(names(fillPlaces([one, null, null], [two], false))).toEqual(['Draft 1', 'Draft 2', null]);
  });

  it('puts a draft carried to another place there, the ones between moving over', () => {
    expect(names(movePlace([one, two, three], 0, 2))).toEqual(['Draft 2', 'Draft 3', 'Draft 1']);
    expect(names(movePlace([one, two, three], 2, 0))).toEqual(['Draft 3', 'Draft 1', 'Draft 2']);
    expect(names(movePlace([one, null, three], 0, 1))).toEqual([null, 'Draft 1', 'Draft 3']);
  });

  it('leaves drafts placed by hand where they are', () => {
    expect(names(fillPlaces([two, null], [three, one], true))).toEqual(['Draft 2', 'Draft 1', 'Draft 3']);
  });
});

describe('a project keeps the order it was started in', () => {
  const later = (id: number, iso: string) => ({ ...file(`Draft ${id}`, iso), id, addedAt: '2026-06-01T00:00:00Z' }) as ProjectDraft;

  it('whatever the drafts are dated', () => {
    for (const dates of [['10', '05', '07'], ['10', '05', '10'], ['03', '02', '01'], ['01', '02', '03']]) {
      const drafts = inGivenOrder(dates.map((d) => file(d, `2026-03-${d}`)), 5, 0);
      expect(ids(sortDrafts(drafts))).toEqual([5, 6, 7]);
      expect(ids(sortDrafts([...drafts].reverse()))).toEqual([5, 6, 7]);
    }
  });

  it('as others join it by date', () => {
    const pair = inGivenOrder([file('a', '2026-03-10'), file('b', '2026-03-01')], 5, 0);
    expect(ids(sortDrafts([...pair, later(7, '2026-02-01'), later(8, '2026-03-05'), later(9, '2026-04-01')]))).toEqual([7, 8, 5, 6, 9]);
    // Without the one it followed, or with its date set by hand, it goes by date.
    expect(ids(sortDrafts([later(9, '2026-02-01'), pair[1]!]))).toEqual([9, 6]);
    expect(ids(sortDrafts([pair[0]!, { ...pair[1]!, follows: undefined }]))).toEqual([6, 5]);
  });

  it('marks nothing when the dates already agree', () => {
    expect(inGivenOrder([file('a'), file('b')], 1, 0).some((d) => 'follows' in d)).toBe(false);
  });
});
