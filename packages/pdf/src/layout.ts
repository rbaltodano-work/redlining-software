// Lays a redline out as lines on pages, the way the review screen's inline redline reads: the revised draft's text,
// with what was removed struck through in place. Pure: text widths come from the `measure` it is given, so it can be
// tested without a PDF and run anywhere.

import { runsOf, type Block, type SegmentKind, type TextRun } from '@redline/diff-core';

export interface Run {
  kind: SegmentKind;
  text: string;
  /** Bold, italic, underline: "b", "i", "u" and their combinations; "" or left out for plain. */
  fmt?: string;
  /** From the line's left edge, in points. */
  x: number;
  width: number;
}

export interface Line {
  /** Top of the line box, from the top of the page, in points. */
  top: number;
  runs: Run[];
  /** The line holds an insertion or deletion (it gets a change bar in the margin). */
  changed: boolean;
}

export interface LaidPage {
  lines: Line[];
}

export interface Frame {
  /** Width of the text column. */
  width: number;
  /** Where text starts on a page, and where it must end, from the page's top. */
  top: number;
  bottom: number;
  /** Where text starts on the first page (below a heading). */
  firstTop: number;
  lineHeight: number;
  /** Space after each paragraph. */
  after: number;
}

/** Width of `text` at the body size, in points, in the face its formatting (`fmt`, as Run's) calls for. */
export type Measure = (text: string, fmt?: string) => number;

interface Piece {
  kind: SegmentKind;
  text: string;
  fmt?: string;
}

const fmtOf = (r: TextRun) => (r.bold ? 'b' : '') + (r.italic ? 'i' : '') + (r.underline ? 'u' : '');
/** A paragraph part's pieces, one per formatting. */
const piecesOf = (kind: SegmentKind, part: { text: string; runs?: TextRun[] }): Piece[] =>
  runsOf(part).map((r) => {
    const fmt = fmtOf(r);
    return fmt ? { kind, text: r.text, fmt } : { kind, text: r.text };
  });
type Item = { type: 'word' | 'space'; pieces: Piece[] } | { type: 'break' };

/** The parts of each paragraph, in order: unchanged, inserted and deleted text. */
export function paragraphsOf(blocks: Block[]): Piece[][] {
  return blocks.map((b) => (b.kind === 'modify' ? b.segments.flatMap((s) => piecesOf(s.kind, s)) : piecesOf(b.kind, b)));
}

export function layout(paragraphs: Piece[][], frame: Frame, measure: Measure): LaidPage[] {
  const pages: LaidPage[] = [{ lines: [] }];
  let y = frame.firstTop;
  for (const pieces of paragraphs) {
    const lines = wrap(items(pieces), frame.width, measure);
    for (const runs of lines) {
      const page = pages.at(-1)!;
      if (y + frame.lineHeight > frame.bottom && page.lines.length > 0) {
        pages.push({ lines: [] });
        y = frame.top;
      }
      pages.at(-1)!.lines.push({ top: y, runs, changed: runs.some((r) => r.kind !== 'equal') });
      y += frame.lineHeight;
    }
    y += frame.after;
  }
  return pages;
}

/** Words, spaces and line breaks. Text with no space between it stays one word even across a change ("$" + "1,200"),
 * so a line never breaks inside it. */
function items(pieces: Piece[]): Item[] {
  const out: Item[] = [];
  for (const { kind, text, fmt } of pieces) {
    for (const token of text.split(/(\n|[^\S\n]+)/)) {
      if (token === '') continue;
      const prev = out.at(-1);
      if (token === '\n') out.push({ type: 'break' });
      else {
        const type = /^\s/.test(token) ? 'space' : 'word';
        const piece: Piece = fmt ? { kind, text: token, fmt } : { kind, text: token };
        if (prev && prev.type === type) prev.pieces.push(piece);
        else out.push({ type, pieces: [piece] });
      }
    }
  }
  return out;
}

/** Greedy line filling, as Word does: a word that doesn't fit goes to the next line; one wider than the column is
 * cut where it reaches the edge. Spaces at the end of a line take no room; at the start of a wrapped line they're
 * dropped. */
function wrap(list: Item[], width: number, measure: Measure): Run[][] {
  const lines: Run[][] = [];
  let line: Run[] = [];
  let x = 0;
  let wrapped = false;
  const put = (p: Piece) => {
    const w = measure(p.text, p.fmt);
    const last = line.at(-1);
    if (last && last.kind === p.kind && (last.fmt ?? '') === (p.fmt ?? '')) {
      last.text += p.text;
      last.width += w;
    } else line.push(p.fmt ? { kind: p.kind, text: p.text, fmt: p.fmt, x, width: w } : { kind: p.kind, text: p.text, x, width: w });
    x += w;
  };
  const end = (soft: boolean) => {
    // Trailing spaces take no room.
    while (line.length) {
      const last = line.at(-1)!;
      const trimmed = last.text.replace(/\s+$/, '');
      if (trimmed === last.text) break;
      if (trimmed === '') line.pop();
      else {
        last.width = measure(trimmed, last.fmt);
        last.text = trimmed;
        break;
      }
    }
    lines.push(line);
    line = [];
    x = 0;
    wrapped = soft;
  };

  for (const item of list) {
    if (item.type === 'break') {
      end(false);
      continue;
    }
    if (item.type === 'space') {
      if (line.length === 0 && wrapped) continue;
      item.pieces.forEach(put);
      continue;
    }
    const w = item.pieces.reduce((n, p) => n + measure(p.text, p.fmt), 0);
    if (x + w > width && line.some((r) => /\S/.test(r.text))) end(true);
    if (w <= width) {
      item.pieces.forEach(put);
      continue;
    }
    // Wider than the column: cut it, character by character.
    for (const p of item.pieces) {
      for (const ch of p.text) {
        const cw = measure(ch, p.fmt);
        if (x + cw > width && x > 0) end(true);
        put({ ...p, text: ch });
      }
    }
  }
  if (line.length || lines.length === 0) end(false);
  return lines;
}
