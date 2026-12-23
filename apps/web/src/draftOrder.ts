// The order of the drafts a project is started from: worked out from their files' names, then kept whatever they are dated.
import type { Draft, ProjectDraft } from './model.ts';

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const WORD = 'draft|version|ver|revision|rev|round|turn';
/** "Draft 2", "v3", "Rev. 4", "version 2.1". */
const NUMBERED = new RegExp(`(?<![a-z])(?:${WORD}|v)[\\s._#-]*(?:no\\.?\\s*)?(\\d+)(?:\\.(\\d+))?(?!\\d)`, 'gi');
/** "2nd draft", "second draft". */
const NTH = new RegExp(`(?<![a-z\\d])(?:(\\d+)(?:st|nd|rd|th)|(${ORDINALS.join('|')}))[\\s._-]+(?:${WORD})(?![a-z])`, 'i');
const YEAR_FIRST = /(?<!\d)(20\d\d)([-_. ]?)(0[1-9]|1[0-2])\2(0[1-9]|[12]\d|3[01])(?!\d)/;
/** Month first, as here in the US: "3-14-2026", "03.14.26". */
const YEAR_LAST = /(?<!\d)(0?[1-9]|1[0-2])([-_.])(0?[1-9]|[12]\d|3[01])\2(20\d\d|\d\d)(?!\d)/;

/** What a file's name says of its place: a draft number (the original before all, the final after), and a date. */
export function placeInName(name: string): { number: number | null; date: string | null } {
  let date: string | null = null;
  // A date's digits are never a draft's number.
  const rest = name
    .replace(YEAR_FIRST, (_, y: string, _s, m: string, d: string) => ((date = `${y}-${m}-${d}`), ' '))
    .replace(YEAR_LAST, (_, m: string, _s, d: string, y: string) => ((date ??= `${y.length === 2 ? `20${y}` : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`), ' '));
  const numbered = [...rest.matchAll(NUMBERED)].at(-1);
  const nth = NTH.exec(rest);
  // "Lease 2", "Lease (2)", or numbered at the front: "02 - Lease".
  const bare = /(?:^|[\s_-])\(?(\d{1,3})\)?\s*$/.exec(rest) ?? /^\s*(\d{1,3})(?=[\s._-])/.exec(rest);
  const number = numbered
    ? Number(numbered[1]) + Number(numbered[2] ?? 0) / 1000
    : nth
      ? nth[1] ? Number(nth[1]) : ORDINALS.indexOf(nth[2]!.toLowerCase()) + 1
      : /(?<![a-z])(?:original|initial)(?![a-z])/i.test(rest)
        ? 0
        : /(?<![a-z])(?:final|execution|executed|signed)(?![a-z])/i.test(rest)
          ? Infinity
          : bare
            ? Number(bare[1])
            : null;
  return { number, date };
}

/**
 * Drafts in the order their names give: by draft number, else by the date in the name. One with no number among others that
 * have one is taken for the first ("Lease", "Lease v2"). Where the names don't say, or say the same, by the drafts' own dates,
 * then by name.
 */
export function inNameOrder<T extends Pick<Draft, 'name' | 'date'>>(drafts: T[]): T[] {
  const said = new Map(drafts.map((d) => [d, placeInName(d.name)]));
  const unnumbered = drafts.filter((d) => said.get(d)!.number === null).length;
  const byNumber = unnumbered < drafts.length && unnumbered <= 1;
  const byDate = drafts.every((d) => said.get(d)!.date !== null);
  const number = (d: T) => said.get(d)!.number ?? 0;
  return [...drafts].sort(
    (a, b) =>
      // Not a subtraction: two finals are Infinity apart from nothing.
      (byNumber && number(a) !== number(b) ? (number(a) < number(b) ? -1 : 1) : 0) ||
      (byDate ? said.get(a)!.date!.localeCompare(said.get(b)!.date!) : 0) ||
      a.date.iso.localeCompare(b.date.iso) ||
      a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
}

/** The New Project page's places, in order: a draft each, or empty. */
export type Places = (Draft | null)[];
export const NO_DRAFTS: Places = [null, null];

/**
 * Drafts dropped on the page: put in order with those there, unless the reviewer has placed those themselves (`placed`); then
 * into the empty places, and more after them.
 */
export function fillPlaces(places: Places, added: Draft[], placed: boolean): Places {
  if (!placed) {
    const all: Places = inNameOrder([...places.filter((d) => d !== null), ...added]);
    // A place whose draft was taken out is still there.
    while (all.length < places.length) all.push(null);
    return all;
  }
  const more = inNameOrder(added);
  return [...places.map((d) => d ?? more.shift() ?? null), ...more];
}

/** The places with room for so many files more: an empty one for each, those already empty among them. */
export function withRoom(places: Places, files: number): Places {
  const short = files - places.filter((d) => d === null).length;
  return short > 0 ? [...places, ...Array<null>(short).fill(null)] : places;
}

/** Where the draft in place `k` is once the one in `from` is put in `to` and those between have moved up or down for it. */
export const placeAfter = (k: number, from: number, to: number) => (k === from ? to : k > from && k <= to ? k - 1 : k < from && k >= to ? k + 1 : k);

/** The places with the draft in `from` put in `to`. */
export function movePlace(places: Places, from: number, to: number): Places {
  const moved = [...places];
  places.forEach((d, k) => (moved[placeAfter(k, from, to)] = d));
  return moved;
}

/** Drafts as a new project's, in the order given: one dated before any it comes after is marked as following the one before. */
export function inGivenOrder(drafts: Draft[], id: number, now: number): ProjectDraft[] {
  let latest = '';
  return drafts.map((d, i) => {
    const early = d.date.iso < latest;
    if (!early) latest = d.date.iso;
    return { ...d, id: id + i, addedAt: new Date(now + i).toISOString(), ...(early && { follows: id + i - 1 }) };
  });
}
