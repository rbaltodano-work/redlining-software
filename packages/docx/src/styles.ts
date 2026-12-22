// What Word's styles give a paragraph and its runs: a heading's bold, size and colour, a justified Normal, the list a
// "Clause Level 1" style numbers itself in. A style adds to the one it is based on, down from the document defaults.
import type { Align, TextRun } from '@redline/diff-core';
import type { Element } from '@xmldom/xmldom';
import { W, childNS, onOff, valOf, type XmlDocument } from './xml.ts';

/** Run properties as set at one level: undefined where nothing is said. A colour of null is "automatic". */
export interface RunProps {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  font?: string;
  sizePt?: number;
  color?: string | null;
}

export interface ParagraphProps {
  run: RunProps;
  align?: Align | 'left';
  numId?: string;
  ilvl?: number;
  /** The style that put the paragraph in a list: a list's level can name the style it belongs to. */
  numStyle?: string;
}

/** A theme font's name ("minorHAnsi" → "Aptos"). */
export type ThemeFont = (theme: string) => string | undefined;

/** The font named by a w:rFonts, a theme font first, as Word has it. */
export function fontOf(fonts: Element | undefined, theme: ThemeFont): string | undefined {
  return theme(fonts?.getAttributeNS(W, 'asciiTheme') ?? '') || fonts?.getAttributeNS(W, 'ascii') || undefined;
}

export function readRunProps(rPr: Element | undefined, theme: ThemeFont): RunProps {
  if (!rPr) return {};
  const out: RunProps = {};
  const set = <K extends keyof RunProps>(key: K, value: RunProps[K]) => {
    if (value !== undefined) out[key] = value;
  };
  set('bold', onOff(rPr, 'b'));
  set('italic', onOff(rPr, 'i'));
  set('underline', onOff(rPr, 'u'));
  const strike = onOff(rPr, 'strike');
  const double = onOff(rPr, 'dstrike');
  set('strike', strike || double || (strike ?? double));
  set('font', fontOf(childNS(rPr, W, 'rFonts'), theme));
  const halfPoints = Number(valOf(rPr, 'sz') ?? '');
  if (halfPoints > 0) out.sizePt = halfPoints / 2;
  const color = valOf(rPr, 'color') ?? '';
  if (/^[0-9a-f]{6}$/i.test(color)) out.color = color.toUpperCase();
  else if (color.toLowerCase() === 'auto') out.color = null;
  return out;
}

export function readAlign(pPr: Element | undefined): Align | 'left' | undefined {
  switch (valOf(pPr, 'jc')) {
    case undefined:
      return undefined;
    case 'center':
      return 'center';
    case 'right':
    case 'end':
      return 'right';
    case 'both':
    case 'distribute':
      return 'justify';
    default:
      return 'left';
  }
}

/** A run's own numbering reference (w:numPr): either part may be missing. */
export function readNumPr(pPr: Element | undefined): { numId?: string; ilvl?: number } {
  const numPr = childNS(pPr, W, 'numPr');
  const numId = valOf(numPr, 'numId');
  const ilvl = valOf(numPr, 'ilvl');
  return { ...(numId !== undefined && { numId }), ...(ilvl !== undefined && { ilvl: Number(ilvl) }) };
}

const isDefault = (s: Element) => ['1', 'true', 'on'].includes(s.getAttributeNS(W, 'default') ?? '');

export class Styles {
  private readonly byId = new Map<string, Element>();
  private readonly defaults: ParagraphProps = { run: {} };
  private readonly normal: string | undefined;
  private readonly paragraphs = new Map<string, ParagraphProps>();
  private readonly characters = new Map<string, RunProps>();
  private readonly theme: ThemeFont;

  constructor(dom: XmlDocument | undefined, theme: ThemeFont) {
    this.theme = theme;
    if (!dom) return;
    const all = dom.getElementsByTagNameNS(W, 'style');
    for (let i = 0; i < all.length; i++) {
      const s = all[i]!;
      const id = s.getAttributeNS(W, 'styleId') ?? '';
      this.byId.set(id, s);
      if (s.getAttributeNS(W, 'type') === 'paragraph' && isDefault(s)) this.normal ??= id;
    }
    const rPr = childNS(dom.getElementsByTagNameNS(W, 'rPrDefault')[0], W, 'rPr');
    const align = readAlign(childNS(dom.getElementsByTagNameNS(W, 'pPrDefault')[0], W, 'pPr'));
    this.defaults = { run: readRunProps(rPr, theme), ...(align && { align }) };
  }

  /** A style and those it is based on, the base first. */
  private chain(id: string): { id: string; el: Element }[] {
    const out: { id: string; el: Element }[] = [];
    const seen = new Set<string>();
    for (let at: string | undefined = id; at !== undefined && !seen.has(at); ) {
      const el = this.byId.get(at);
      if (!el) break;
      seen.add(at);
      out.unshift({ id: at, el });
      at = valOf(el, 'basedOn');
    }
    return out;
  }

  /** What a paragraph style gives, the document defaults included; the default style's without an id. */
  paragraph(id = this.normal ?? ''): ParagraphProps {
    let got = this.paragraphs.get(id);
    if (!got) {
      got = { ...this.defaults, run: { ...this.defaults.run } };
      for (const { id: at, el } of this.chain(id)) {
        Object.assign(got.run, readRunProps(childNS(el, W, 'rPr'), this.theme));
        const pPr = childNS(el, W, 'pPr');
        const align = readAlign(pPr);
        if (align) got.align = align;
        const num = readNumPr(pPr);
        Object.assign(got, num);
        if (num.numId !== undefined) got.numStyle = at;
      }
      this.paragraphs.set(id, got);
    }
    return got;
  }

  character(id: string): RunProps {
    let got = this.characters.get(id);
    if (!got) {
      got = {};
      for (const { el } of this.chain(id)) Object.assign(got, readRunProps(childNS(el, W, 'rPr'), this.theme));
      this.characters.set(id, got);
    }
    return got;
  }

  /** The list a numbering style stands for (w:numStyleLink). */
  numberingOf(id: string): string | undefined {
    return readNumPr(childNS(this.byId.get(id), W, 'pPr')).numId;
  }

  /** A run's formatting: its paragraph's style, its character style, then its own properties (w:rPr). */
  run(paragraph: RunProps, rPr: Element | undefined): RunProps {
    const out: RunProps = { ...paragraph };
    const style = valOf(rPr, 'rStyle');
    if (style) {
      const c = this.character(style);
      Object.assign(out, c);
      // Bold, italic and strike are switches between the two styles: a bold character style in a bold heading is plain.
      for (const k of ['bold', 'italic', 'strike'] as const) if (c[k] !== undefined) out[k] = c[k] ? !paragraph[k] : !!paragraph[k];
    }
    return Object.assign(out, readRunProps(rPr, this.theme));
  }
}

/** Formatting as a draft keeps it: only what is on, and only what differs from the body's own font and size. */
export function keptFormat(p: RunProps, body: { family?: string; sizePt?: number }): Omit<TextRun, 'text'> {
  return {
    ...(p.bold && { bold: true }),
    ...(p.italic && { italic: true }),
    ...(p.underline && { underline: true }),
    ...(p.strike && { strike: true }),
    ...(p.font && p.font.toLowerCase() !== (body.family ?? '').toLowerCase() && { font: p.font }),
    ...(p.sizePt && p.sizePt !== body.sizePt && { sizePt: p.sizePt }),
    ...(p.color && p.color !== '000000' && { color: p.color }),
  };
}
