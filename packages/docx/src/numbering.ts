// Word's automatic numbers. A numbered paragraph's text doesn't hold its "2.1" or "(a)": it names a list and a level, and
// Word counts. Here the counting is done as Word does it, so each number can be read as part of the text.
import type { Element } from '@xmldom/xmldom';
import { readRunProps, type RunProps, type ThemeFont } from './styles.ts';
import { W, childNS, childrenOf, onOff, valOf, type XmlDocument } from './xml.ts';

interface Level {
  start: number;
  format: string;
  /** "%1.%2": each %n is the number at level n. */
  text: string;
  /** What Word puts between the number and the text. */
  after: string;
  /** The paragraph style this level belongs to. */
  style?: string;
  /** Every number in it in figures, whatever its level's own format (w:isLgl). */
  legal: boolean;
  /** Starts again only after a level up to this one (1 is the top); 0 never. Undefined: after any level above. */
  restart?: number;
  run: RunProps;
}

interface List {
  /** Lists made from the same definition count on from each other. */
  counters: string;
  levels: Map<number, Level>;
  /** Levels this list starts at a number of its own, the first time it is used. */
  starts: Map<number, number>;
}

export interface Label {
  /** "2.1" with the tab or space after it. */
  text: string;
  run: RunProps;
}

export class Numbering {
  private readonly lists = new Map<string, List>();
  private readonly counts = new Map<string, (number | undefined)[]>();
  private readonly used = new Set<string>();

  constructor(dom: XmlDocument | undefined, theme: ThemeFont, numberingOf: (style: string) => string | undefined) {
    if (!dom?.documentElement) return;
    const parts = childrenOf(dom.documentElement);
    const abstracts = new Map<string, Element>();
    const nums = new Map<string, Element>();
    for (const el of parts) {
      if (el.localName === 'abstractNum') abstracts.set(el.getAttributeNS(W, 'abstractNumId') ?? '', el);
      if (el.localName === 'num') nums.set(el.getAttributeNS(W, 'numId') ?? '', el);
    }
    for (const [numId, num] of nums) {
      let id = valOf(num, 'abstractNumId') ?? '';
      // A definition that only points at a numbering style's list.
      const link = valOf(abstracts.get(id), 'numStyleLink');
      const linked = link && nums.get(numberingOf(link) ?? '');
      if (linked) id = valOf(linked, 'abstractNumId') ?? id;
      const levels = new Map<number, Level>();
      const abstract = abstracts.get(id);
      const read = (parent: Element | undefined) => {
        for (const lvl of parent ? childrenOf(parent) : []) {
          if (lvl.localName === 'lvl') levels.set(Number(lvl.getAttributeNS(W, 'ilvl')), readLevel(lvl, theme));
        }
      };
      read(abstract);
      const starts = new Map<number, number>();
      for (const o of childrenOf(num)) {
        if (o.localName !== 'lvlOverride') continue;
        read(o);
        const start = valOf(o, 'startOverride');
        if (start !== undefined) starts.set(Number(o.getAttributeNS(W, 'ilvl')), Number(start));
      }
      this.lists.set(numId, { counters: id, levels, starts });
    }
  }

  /** The level of a list that belongs to a paragraph style. */
  levelOfStyle(numId: string, style: string): number | undefined {
    for (const [i, level] of this.lists.get(numId)?.levels ?? []) if (level.style === style) return i;
    return undefined;
  }

  /** Counts the next paragraph at a level of a list, and gives the number Word shows on it; undefined for none. */
  next(numId: string, ilvl: number): Label | undefined {
    const list = this.lists.get(numId);
    const level = list?.levels.get(ilvl);
    if (!list || !level) return undefined;
    let counts = this.counts.get(list.counters);
    if (!counts) this.counts.set(list.counters, (counts = []));
    if (!this.used.has(numId)) {
      this.used.add(numId);
      for (const [i, start] of list.starts) counts[i] = start - 1;
    }
    const startOf = (i: number) => list.starts.get(i) ?? list.levels.get(i)?.start ?? 1;
    counts[ilvl] = (counts[ilvl] ?? startOf(ilvl) - 1) + 1;
    // A level never used above this one shows where it starts.
    for (let i = 0; i < ilvl; i++) counts[i] ??= startOf(i);
    for (const [i, below] of list.levels) {
      if (i <= ilvl) continue;
      if (below.restart === undefined || (below.restart > 0 && ilvl < below.restart)) counts[i] = undefined;
    }
    const label =
      level.format === 'bullet'
        ? '•'
        : level.format === 'none' && !/%/.test(level.text)
          ? level.text
          : level.text.replace(/%([1-9])/g, (_, n: string) => {
              const i = Number(n) - 1;
              const format = list.levels.get(i)?.format ?? 'decimal';
              return formatNumber(counts[i] ?? startOf(i), level.legal && format !== 'none' ? 'decimal' : format);
            });
    if (!label.trim()) return undefined;
    // A bullet is drawn in a symbol font, at a size that suits it there: not here.
    const { font: _font, sizePt: _size, ...plain } = level.run;
    return { text: label + level.after, run: level.format === 'bullet' ? plain : level.run };
  }
}

function readLevel(lvl: Element, theme: ThemeFont): Level {
  const suffix = valOf(lvl, 'suff') ?? 'tab';
  const restart = valOf(lvl, 'lvlRestart');
  const style = valOf(lvl, 'pStyle');
  return {
    start: Number(valOf(lvl, 'start') ?? 1),
    format: valOf(lvl, 'numFmt') ?? 'decimal',
    text: valOf(lvl, 'lvlText') ?? '',
    after: suffix === 'tab' ? '\t' : suffix === 'space' ? ' ' : '',
    legal: onOff(lvl, 'isLgl') ?? false,
    run: readRunProps(childNS(lvl, W, 'rPr'), theme),
    ...(style !== undefined && { style }),
    ...(restart !== undefined && { restart: Number(restart) }),
  };
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const ORDINALS: Record<string, string> = { One: 'First', Two: 'Second', Three: 'Third', Five: 'Fifth', Eight: 'Eighth', Nine: 'Ninth', Twelve: 'Twelfth' };

function cardinal(n: number): string {
  if (n < 1 || n > 99) return String(n);
  return n < 20 ? ONES[n]! : TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : '');
}
function ordinal(n: number): string {
  const words = cardinal(n);
  const last = words.split('-').at(-1)!;
  if (/\d/.test(last)) return nth(n);
  return words.slice(0, words.length - last.length) + (ORDINALS[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`));
}
const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));

function roman(n: number): string {
  let out = '';
  for (const [v, s] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as const) {
    for (; n >= v; n -= v) out += s;
  }
  return out;
}

/** A number in one of Word's formats (w:numFmt); in figures for one not known here. */
export function formatNumber(n: number, format: string): string {
  // After Z come AA, BB, CC.
  const letter = n > 0 ? String.fromCharCode(65 + ((n - 1) % 26)).repeat(Math.ceil(n / 26)) : String(n);
  switch (format) {
    case 'none':
      return '';
    case 'decimalZero':
      return String(n).padStart(2, '0');
    case 'upperLetter':
      return letter;
    case 'lowerLetter':
      return letter.toLowerCase();
    case 'upperRoman':
      return n > 0 ? roman(n) : String(n);
    case 'lowerRoman':
      return n > 0 ? roman(n).toLowerCase() : String(n);
    case 'ordinal':
      return nth(n);
    case 'cardinalText':
      return cardinal(n);
    case 'ordinalText':
      return ordinal(n);
    default:
      return String(n);
  }
}
