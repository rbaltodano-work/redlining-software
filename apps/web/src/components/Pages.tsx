// Drafts drawn as real pages: each draft is laid out at its own page size, margins, font and paragraph spacing
// (from the .docx; A4 when it doesn't say), then cut into pages between lines, the way Word paginates.
//
// How: every paragraph is first laid out once, invisibly, at the page's text width ("measure"). From that we know
// where each line ends. Pages are filled greedily up to the page's text height and break between two lines (or
// after a paragraph). Each page then shows the paragraphs that fall in its range, positioned and clipped, so a
// paragraph split over two pages shows its first lines on one and the rest on the next. Pages are drawn at full
// size and scaled down as a whole (transform), so the lines wrap exactly as measured.

import type { DocFont, PageSetup, ParagraphSpacing } from '@redline/docx';
import type { Align, Paragraph } from '@redline/diff-core';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useNarrow, usePhone } from '../breakpoints.ts';
import { ASIDE, CommentLayer, FROM_PAGE, hasComments, railRoom, type EditComments, type Pending } from './Comments.tsx';
import { PAD_Y, foundShape, type Line } from './foundShape.ts';
import type { Unit } from './pageText.ts';

export interface DocLayout {
  font: DocFont;
  page: PageSetup;
  spacing: ParagraphSpacing;
}

export interface DocItem {
  /** Index of the block in the redline: the same paragraph in both drafts has the same block. */
  block: number;
  /** Paragraph number shown in the margin; null for none. */
  number: number | null;
  changed: boolean;
  /** The paragraph's alignment, when not left. */
  align?: Align;
  content: ReactNode;
}

export const PX_PER_PT = 96 / 72;
const FALLBACK_FAMILY = '"Times New Roman", Times, serif';
/** Word's "single" line height for common fonts, as a multiple of the font size (ascent + descent + line gap). */
const SINGLE_LINE: Record<string, number> = {
  calibri: 1.22, aptos: 1.2, cambria: 1.17, arial: 1.15, 'times new roman': 1.15, georgia: 1.14, garamond: 1.12,
};

export function docVars(layout: DocLayout): CSSProperties {
  const { font, spacing } = layout;
  const family = font.family ? `"${font.family.replace(/["\\;]/g, '')}", ${FALLBACK_FAMILY}` : FALLBACK_FAMILY;
  const single = SINGLE_LINE[font.family?.toLowerCase() ?? ''] ?? 1.15;
  const line = spacing.lineExactPt ? `${spacing.lineExactPt}pt` : String(single * (spacing.lineMultiple ?? 1));
  return {
    '--doc-font': family,
    '--doc-size': `${font.sizePt ?? 12}pt`,
    '--doc-line': line,
    '--doc-after': `${spacing.afterPt ?? 0}pt`,
  } as CSSProperties;
}

interface Geo {
  top: number;
  bottom: number;
  lines: { top: number; bottom: number }[];
}

interface PageRange {
  start: number;
  end: number;
}

/** Positions of each paragraph and its lines, relative to the measuring column. */
function measure(column: HTMLElement): Geo[] {
  const base = column.getBoundingClientRect().top;
  const range = document.createRange();
  return Array.from(column.children as HTMLCollectionOf<HTMLElement>).map((p) => {
    const box = p.getBoundingClientRect();
    range.selectNodeContents(p.querySelector('.doc-text') ?? p);
    const rects = Array.from(range.getClientRects())
      .filter((r) => r.height > 0)
      .sort((a, b) => a.top - b.top);
    const lines: Geo['lines'] = [];
    for (const r of rects) {
      const top = r.top - base;
      const bottom = r.bottom - base;
      const last = lines.at(-1);
      if (last && top < last.bottom - 1) {
        last.top = Math.min(last.top, top);
        last.bottom = Math.max(last.bottom, bottom);
      } else {
        lines.push({ top, bottom });
      }
    }
    return { top: box.top - base, bottom: box.bottom - base, lines };
  });
}

/** Fills pages of `height` px greedily, breaking between lines or after a paragraph. */
export function paginate(geo: Geo[], height: number): PageRange[] {
  const first = geo[0];
  const last = geo.at(-1);
  if (!first || !last) return [{ start: 0, end: 0 }];
  // Candidate breaks: midway between two lines of a paragraph, or at a paragraph's end.
  const breaks: { y: number; para: number; end: boolean }[] = [];
  geo.forEach((g, para) => {
    for (let j = 0; j < g.lines.length - 1; j++) {
      breaks.push({ y: (g.lines[j]!.bottom + g.lines[j + 1]!.top) / 2, para, end: false });
    }
    breaks.push({ y: g.bottom, para, end: true });
  });

  const pages: PageRange[] = [];
  let start = first.top;
  let i = 0;
  while (start < last.bottom - 0.5) {
    const limit = start + height;
    let best = -1;
    while (i < breaks.length && breaks[i]!.y <= limit + 0.5) {
      if (breaks[i]!.y > start + 0.5) best = i;
      i++;
    }
    if (best === -1) {
      // A single line taller than the page: cut it.
      pages.push({ start, end: limit });
      start = limit;
      continue;
    }
    const b = breaks[best]!;
    pages.push({ start, end: b.y });
    // A new page doesn't start with the previous paragraph's spacing after.
    start = b.end ? (geo[b.para + 1]?.top ?? last.bottom) : b.y;
  }
  return pages;
}

/** `top`: where it is on its page (px); none where it lies in the run of the text. Drawn again only if it changes. */
const Para = memo(function Para({ item, top }: { item: DocItem; top?: number }) {
  return (
    <p className={item.changed ? 'doc-p changed' : 'doc-p'} data-block={item.block} style={{ ...(top !== undefined && { top }), ...(item.align && { textAlign: item.align }) }}>
      {item.number !== null && (
        <span className="doc-num" aria-hidden="true">
          <i>{item.number}</i>
        </span>
      )}
      <span className="doc-text">{item.content}</span>
    </p>
  );
});

/** Laid out the same as before. */
const sameGeo = (a: Geo[], b: Geo[]) =>
  a.length === b.length &&
  a.every((g, i) => {
    const h = b[i]!;
    return g.top === h.top && g.bottom === h.bottom && g.lines.length === h.lines.length && g.lines.every((l, j) => l.top === h.lines[j]!.top && l.bottom === h.lines[j]!.bottom);
  });

/**
 * On a phone the draft isn't drawn as pages: an A4 page shrunk to a phone's width leaves its text about a third of its
 * size. Its paragraphs run on one sheet the screen's width instead, in the draft's font at a size that can be read, as
 * Word's mobile view does. The structure is the pages' (one slot, page and body), so blockTops and markCurrent work
 * on it unchanged.
 */
function FlowDocument({ items, layout, onPaged }: { items: DocItem[]; layout: DocLayout; onPaged?: (pageCount: number) => void }) {
  const vars = useMemo(() => docVars(layout), [layout]);
  const onPagedRef = useRef(onPaged);
  onPagedRef.current = onPaged;
  // Before paint, as PagedDocument's below.
  useLayoutEffect(() => {
    onPagedRef.current?.(1);
  }, [items, vars]);
  return (
    <div className="paged flow" style={{ ...vars, '--page-scale': 1 } as CSSProperties} data-scale={1}>
      <div className="page-slot">
        <div className="doc-page">
          <div className="page-body">
            {items.map((item) => (
              <Para key={item.block} item={item} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export const PagedDocument = memo(function PagedDocument({
  items,
  layout,
  scale,
  onPaged,
}: {
  items: DocItem[];
  layout: DocLayout;
  scale: number;
  onPaged?: (pageCount: number) => void;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [laid, setLaid] = useState<{ geo: Geo[]; pages: PageRange[] } | null>(null);
  const { widthPt, heightPt, marginPt } = layout.page;
  const pageW = widthPt * PX_PER_PT;
  const pageH = heightPt * PX_PER_PT;
  const textW = (widthPt - marginPt.left - marginPt.right) * PX_PER_PT;
  const textH = (heightPt - marginPt.top - marginPt.bottom) * PX_PER_PT;
  const vars = useMemo(() => docVars(layout), [layout]);

  useLayoutEffect(() => {
    let live = true;
    const run = () => {
      const column = measureRef.current;
      if (!live || !column) return;
      const geo = measure(column);
      const pages = paginate(geo, textH);
      // Measured again and nothing moved: the pages stand as they are.
      setLaid((was) => (was && sameGeo(was.geo, geo) && was.pages.length === pages.length && was.pages.every((p, i) => p.start === pages[i]!.start && p.end === pages[i]!.end) ? was : { geo, pages }));
    };
    run();
    // Measure again once the document's font has loaded: line breaks depend on it.
    void document.fonts?.ready.then(run);
    return () => {
      live = false;
    };
  }, [items, textW, textH, vars]);

  const onPagedRef = useRef(onPaged);
  onPagedRef.current = onPaged;
  // Before paint, so a view opened where the reader was is scrolled there on its first frame.
  useLayoutEffect(() => {
    if (laid) onPagedRef.current?.(laid.pages.length);
  }, [laid, scale]);

  return (
    <div className="paged" style={{ ...vars, '--page-scale': scale } as CSSProperties} data-scale={scale}>
      <div className="measure" ref={measureRef} style={{ width: textW }} aria-hidden="true">
        {items.map((item) => (
          <Para key={item.block} item={item} />
        ))}
      </div>
      {laid?.pages.map((page, n) => (
        <div key={n} className="page-slot" style={{ width: pageW * scale, height: pageH * scale }}>
          <div className="doc-page" style={{ width: pageW, height: pageH, transform: `scale(${scale})` }}>
            <div
              className="page-body"
              style={{ top: marginPt.top * PX_PER_PT, left: marginPt.left * PX_PER_PT, width: textW, height: page.end - page.start }}
            >
              {items.map((item, i) => {
                const g = laid.geo[i];
                if (!g || g.top >= page.end - 0.5 || g.bottom <= page.start + 0.5) return null;
                return <Para key={item.block} item={item} top={g.top - page.start} />;
              })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
});

/** The comments of the draft on a pane's pages. */
export interface PageComments {
  paragraphs: Paragraph[];
  /** Each block's paragraph in that draft, for those that have one; the same number when not given. */
  paragraphOf?: Map<number, number>;
  onEdit: EditComments;
  /** The pages are at the left of the desk, not in its middle (side by side). */
  start?: boolean;
}

/**
 * Cards coming beside the pages, or going, move and resize them: what was at the reader's eye stays there. `gap` lies between
 * pages, whatever their size. The panes' own scroller only: with the cards under the page nothing moves.
 */
export function useRailShift(desk: HTMLElement | null, lead: number, pad: number, scale: number, pageH: number, gap: number) {
  const was = useRef({ off: pad - lead, scale, scroll: 0 });
  useEffect(() => {
    if (!desk) return;
    const note = () => (was.current.scroll = desk.scrollTop);
    note();
    desk.addEventListener('scroll', note, { passive: true });
    return () => desk.removeEventListener('scroll', note);
  }, [desk]);
  useLayoutEffect(() => {
    // In the middle of the screen, over the page (Write's tools): in the middle of the page still.
    const docs = desk?.closest<HTMLElement>('.review-docs');
    docs?.style.setProperty('--rail-lead', `${lead}px`);
    docs?.style.setProperty('--rail-pad', `${pad}px`);
    const off = pad - lead;
    const { off: off0, scale: scale0, scroll } = was.current;
    was.current = { off, scale, scroll };
    if (!desk || off === off0 || scale === scale0 || scale0 <= 0 || scale <= 0 || scroll <= 0) return;
    const top = parseFloat(getComputedStyle(desk).paddingTop) || 0;
    const eye = desk.clientHeight * 0.3;
    const y = Math.max(0, scroll + eye - top);
    const before = pageH * scale0 + gap;
    const after = pageH * scale + gap;
    const page = Math.floor(y / before);
    desk.scrollTop = top + page * after + (y - page * before) * (scale / scale0) - eye;
    was.current.scroll = desk.scrollTop;
  }, [desk, lead, pad, scale, pageH, gap]);
}

/** Title bar plus a scrolling desk with the document's pages, scaled to fit the desk's width. */
export function DocPane({
  name,
  role,
  layout,
  items,
  scrollRef,
  onPaged,
  onScroll,
  over,
  gutter = 12,
  aside = false,
  comments,
}: {
  name: string;
  role: string;
  layout: DocLayout;
  items: DocItem[];
  scrollRef: (el: HTMLDivElement | null) => void;
  onPaged?: () => void;
  onScroll?: () => void;
  /** Drawn over the pages, in their scroller: what is done to this draft in side by side (ReviewPage). */
  over?: ReactNode;
  /** Room each side of the pages, for their shadow. */
  gutter?: number;
  /** Keep room at the left for Compare's thumbnail of the other draft. */
  aside?: boolean;
  /** The draft's comments, beside its pages. */
  comments?: PageComments;
}) {
  const [desk, setDesk] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const phone = usePhone();
  const scrollRefRef = useRef(scrollRef);
  scrollRefRef.current = scrollRef;
  const onPagedRef = useRef(onPaged);
  onPagedRef.current = onPaged;
  const deskRef = useCallback((el: HTMLDivElement | null) => {
    setDesk(el);
    scrollRefRef.current(el);
  }, []);
  const [version, setVersion] = useState(0);
  const paged = useCallback(() => {
    setVersion((n) => n + 1);
    onPagedRef.current?.();
  }, []);
  const [pending, setPending] = useState<Pending | null>(null);
  const narrow = useNarrow();

  useLayoutEffect(() => {
    if (!desk) return;
    const ro = new ResizeObserver(() => setWidth(desk.clientWidth));
    ro.observe(desk);
    setWidth(desk.clientWidth);
    return () => ro.disconnect();
  }, [desk]);

  const pageW = layout.page.widthPt * PX_PER_PT;
  const pageH = layout.page.heightPt * PX_PER_PT;
  const rail = !narrow && comments !== undefined && (pending !== null || hasComments(comments.paragraphs));
  const { lead, pad, scale } = railRoom(width, pageW, gutter, rail && (comments.start ? 'start' : 'centre'), aside && !phone ? ASIDE : 0);
  // Its edges, from the desk's left one.
  const pageLeft = comments?.start ? gutter : (width + lead - pad - pageW * scale) / 2;
  const pageRight = pageLeft + pageW * scale;
  useRailShift(desk, lead, pad, scale, pageH, 20);
  // For the thumbnail, which stands beside the page.
  useLayoutEffect(() => {
    if (aside) desk?.closest<HTMLElement>('.review-docs')?.style.setProperty('--page-left', `${pageLeft}px`);
  }, [desk, aside, pageLeft]);

  const paragraphOf = comments?.paragraphOf;
  const units = (): Unit[] =>
    [...(desk?.querySelectorAll<HTMLElement>('.doc-page .doc-p[data-block]') ?? [])].flatMap((p) => {
      const block = Number(p.dataset.block);
      const paragraph = paragraphOf ? paragraphOf.get(block) : block;
      const el = p.querySelector('.doc-text');
      return paragraph === undefined || !el ? [] : [{ paragraph, el }];
    });

  return (
    <section className="doc-pane" aria-label={`${role}: ${name}`}>
      <div
        className="doc-desk"
        ref={deskRef}
        onScroll={onScroll}
        style={{ ...(lead && { paddingLeft: lead }), ...(pad && { paddingRight: pad }), '--page-w': `${pageW * scale}px` } as CSSProperties}
      >
        {over}
        {phone ? (
          <FlowDocument items={items} layout={layout} onPaged={paged} />
        ) : (
          scale > 0 && <PagedDocument items={items} layout={layout} scale={scale} onPaged={paged} />
        )}
        {comments && (
          <CommentLayer
            desk={desk}
            paragraphs={comments.paragraphs}
            units={units}
            version={version}
            left={pageRight + FROM_PAGE}
            pending={pending}
            onPending={setPending}
            onEdit={comments.onEdit}
          />
        )}
      </div>
    </section>
  );
}

/**
 * First on-page position (in the desk's scroll coordinates) of each block shown in a pane. Read from offsets, not
 * screen boxes, so pages still rising into place (their entrance animation) don't throw the positions off.
 */
export function blockTops(desk: HTMLElement): Map<number, number> {
  const tops = new Map<number, number>();
  const paged = desk.querySelector<HTMLElement>('.paged');
  if (!paged) return tops;
  const scale = Number(paged.dataset.scale) || 1;
  for (const el of paged.querySelectorAll<HTMLElement>('.doc-page .doc-p[data-block]')) {
    const block = Number(el.dataset.block);
    const body = el.offsetParent as HTMLElement | null; // .page-body
    const slot = el.closest<HTMLElement>('.page-slot');
    if (tops.has(block) || !body || !slot) continue;
    tops.set(block, paged.offsetTop + slot.offsetTop + (body.offsetTop + el.offsetTop) * scale);
  }
  return tops;
}

/** The page of a pane that shows most of itself on screen: where the reader is. */
export function pageInView(pane: Element): HTMLElement | null {
  const view = pane.getBoundingClientRect();
  const top = Math.max(0, view.top);
  const bottom = Math.min(window.innerHeight, view.bottom);
  let front: HTMLElement | null = null;
  let most = 0;
  for (const page of pane.querySelectorAll<HTMLElement>('.page-slot > .doc-page')) {
    const r = page.getBoundingClientRect();
    const seen = Math.min(bottom, r.bottom) - Math.max(top, r.top);
    if (seen > most) [front, most] = [page, seen];
  }
  return front;
}

/** Marks the change being reviewed wherever it appears in `root` (both drafts, every page it spans). */
export function markCurrent(root: ParentNode, block: number | null) {
  for (const el of root.querySelectorAll('.doc-p.current')) el.classList.remove('current');
  if (block === null) return;
  for (const el of root.querySelectorAll(`.doc-page .doc-p[data-block="${block}"]`)) el.classList.add('current');
}

/** Where a block is drawn, from its first line to its last, over every page it spans (the desk's scroll coordinates, as blockTops). */
function blockSpan(desk: HTMLElement, block: number): { top: number; bottom: number } | null {
  const paged = desk.querySelector<HTMLElement>('.paged');
  if (!paged) return null;
  const scale = Number(paged.dataset.scale) || 1;
  let span: { top: number; bottom: number } | null = null;
  for (const el of paged.querySelectorAll<HTMLElement>(`.doc-page .doc-p[data-block="${block}"]`)) {
    const body = el.offsetParent as HTMLElement | null; // .page-body
    const slot = el.closest<HTMLElement>('.page-slot');
    if (!body || !slot) continue;
    const at = (y: number) => paged.offsetTop + slot.offsetTop + (body.offsetTop + y) * scale;
    const top = at(Math.max(0, el.offsetTop));
    const bottom = at(Math.min(body.offsetHeight, el.offsetTop + el.offsetHeight));
    span = span ? { top: Math.min(span.top, top), bottom: Math.max(span.bottom, bottom) } : { top, bottom };
  }
  return span;
}

/** The lines of a paragraph drawn on a page, each as wide as its words, in the paragraph's own unscaled pixels. */
function wordLines(p: HTMLElement): Line[] {
  const box = p.getBoundingClientRect();
  const scale = box.width / p.offsetWidth || 1;
  const range = document.createRange();
  range.selectNodeContents(p.querySelector('.doc-text') ?? p);
  const lines: Line[] = [];
  const rects = Array.from(range.getClientRects()).filter((r) => r.height > 0 && r.width > 0);
  for (const r of rects.sort((a, b) => a.top - b.top)) {
    const l = { left: (r.left - box.left) / scale, right: (r.right - box.left) / scale, top: (r.top - box.top) / scale, bottom: (r.bottom - box.top) / scale };
    const last = lines.at(-1);
    // On the same line if its middle is: tall lines set close can overlap a little.
    if (last && (l.top + l.bottom) / 2 < last.bottom) {
      lines[lines.length - 1] = { left: Math.min(last.left, l.left), right: Math.max(last.right, l.right), top: Math.min(last.top, l.top), bottom: Math.max(last.bottom, l.bottom) };
    } else lines.push(l);
  }
  return lines;
}

/** The least room over a passage opened at (px). */
const FOUND_TOP = 32;

/**
 * Opens a desk at the paragraph the reader came for: in the middle, or as near as the draft's ends let it. One too tall to
 * fit starts near the top instead, so it is read from its first line. Lit, unless it has been already (`light`).
 */
export function openAtFound(desk: HTMLElement, block: number, light = true) {
  const span = blockSpan(desk, block);
  if (!span) return;
  desk.scrollTo({ top: span.top - Math.max(FOUND_TOP, (desk.clientHeight - (span.bottom - span.top)) / 2), behavior: 'instant' });
  if (light) markFound(desk, block);
}

/**
 * Lights the paragraph the reader came for, on every page it spans: gold, fading away (app.css `.found`). A page's text
 * area clips at its margins, so the gold is fitted to it: where the paragraph goes on to another page it is drawn round
 * the lines on this one; where it is the first or last thing on the page, the clip makes room for its edge. One paragraph
 * is lit at a time. `sought`: gone to within the draft, so the gold fades in where the reader can already see it.
 */
export function markFound(root: ParentNode, block: number, sought = false) {
  for (const el of root.querySelectorAll<HTMLElement>('.doc-p.found')) unmarkFound(el);
  for (const el of root.querySelectorAll<HTMLElement>(`.doc-page .doc-p[data-block="${block}"]`)) {
    const body = el.parentElement!;
    // The part of the paragraph on this page, from its own top.
    const from = -el.offsetTop;
    const to = from + body.offsetHeight;
    const cutAbove = from > 1;
    const cutBelow = to < el.offsetHeight - 1;
    const lines = wordLines(el).filter((l) => (l.top + l.bottom) / 2 > from && (l.top + l.bottom) / 2 < to);
    if (lines.length === 0) continue;
    el.style.setProperty('--found-shape', `path("${foundShape(lines, cutAbove ? from : undefined, cutBelow ? to : undefined)}")`);
    if (!cutAbove && !el.previousElementSibling) body.style.setProperty('--over-top', `${-PAD_Y}px`);
    if (!cutBelow && !el.nextElementSibling) body.style.setProperty('--over-bottom', `${-PAD_Y}px`);
    // Measured afresh, so one lit again starts from the beginning.
    void el.offsetWidth;
    el.classList.add('found');
    el.classList.toggle('sought', sought);
    // By name: its number's entrance, inside it, ends first and bubbles up here.
    el.addEventListener('animationend', function done(e) {
      if (e.animationName !== 'found-fade') return;
      unmarkFound(el);
      el.removeEventListener('animationend', done);
    });
  }
}

function unmarkFound(el: HTMLElement) {
  el.classList.remove('found', 'sought');
  el.style.removeProperty('--found-shape');
  for (const v of ['--over-top', '--over-bottom']) el.parentElement?.style.removeProperty(v);
}
