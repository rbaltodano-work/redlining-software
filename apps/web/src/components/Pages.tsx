// Drafts drawn as real pages: each draft is laid out at its own page size, margins, font and paragraph spacing
// (from the .docx; A4 when it doesn't say), then cut into pages between lines, the way Word paginates.
//
// How: every paragraph is first laid out once, invisibly, at the page's text width ("measure"). From that we know
// where each line ends. Pages are filled greedily up to the page's text height and break between two lines (or
// after a paragraph). Each page then shows the paragraphs that fall in its range, positioned and clipped, so a
// paragraph split over two pages shows its first lines on one and the rest on the next. Pages are drawn at full
// size and scaled down as a whole (transform), so the lines wrap exactly as measured.

import type { DocFont, PageSetup, ParagraphSpacing } from '@redline/docx';
import type { Align } from '@redline/diff-core';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { usePhone } from '../breakpoints.ts';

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

function Para({ item, style }: { item: DocItem; style?: CSSProperties }) {
  return (
    <p className={item.changed ? 'doc-p changed' : 'doc-p'} data-block={item.block} style={item.align ? { ...style, textAlign: item.align } : style}>
      {item.number !== null && (
        <span className="doc-num" aria-hidden="true">
          <i>{item.number}</i>
        </span>
      )}
      <span className="doc-text">{item.content}</span>
    </p>
  );
}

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
  useEffect(() => {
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

export function PagedDocument({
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
      setLaid({ geo, pages: paginate(geo, textH) });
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
  useEffect(() => {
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
                return <Para key={item.block} item={item} style={{ top: g.top - page.start }} />;
              })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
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
  under,
  gutter = 12,
}: {
  name: string;
  role: string;
  layout: DocLayout;
  items: DocItem[];
  scrollRef: (el: HTMLDivElement | null) => void;
  onPaged?: () => void;
  onScroll?: () => void;
  /** Drawn behind the first page, the size of a page: the page beneath in a stack. */
  under?: ReactNode;
  /** Room each side of the pages, for their shadow (and the turned page beneath). */
  gutter?: number;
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
  const paged = useCallback(() => {
    onPagedRef.current?.();
  }, []);

  useLayoutEffect(() => {
    if (!desk) return;
    const ro = new ResizeObserver(() => setWidth(desk.clientWidth));
    ro.observe(desk);
    setWidth(desk.clientWidth);
    return () => ro.disconnect();
  }, [desk]);

  const pageW = layout.page.widthPt * PX_PER_PT;
  const pageH = layout.page.heightPt * PX_PER_PT;
  const scale = width > 0 ? Math.min(1, (width - gutter * 2) / pageW) : 0;

  return (
    <section className="doc-pane" aria-label={`${role}: ${name}`}>
      <div
        className="doc-desk"
        ref={deskRef}
        onScroll={onScroll}
      >
        {phone ? (
          // No page beneath on a phone: it is drawn page-sized, and the sheet here isn't a page.
          <FlowDocument items={items} layout={layout} onPaged={paged} />
        ) : (
          <>
            {scale > 0 && under && (
              <div className="stack-under" style={{ width: pageW * scale, height: pageH * scale, left: `calc(50% - ${(pageW * scale) / 2}px)` }}>
                {under}
              </div>
            )}
            {scale > 0 && <PagedDocument items={items} layout={layout} scale={scale} onPaged={paged} />}
          </>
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

/** Marks the change being reviewed wherever it appears in `root` (both drafts, every page it spans). */
export function markCurrent(root: ParentNode, block: number | null) {
  for (const el of root.querySelectorAll('.doc-p.current')) el.classList.remove('current');
  if (block === null) return;
  for (const el of root.querySelectorAll(`.doc-page .doc-p[data-block="${block}"]`)) el.classList.add('current');
}
