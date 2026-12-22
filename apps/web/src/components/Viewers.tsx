// The two document views. Side by side: the original and the revised draft, each paginated on its own pages, in
// two scrolling desks kept in step by matching paragraphs, a hairline between them. Stack: the revised draft with
// both drafts' changes, the original's first page lying turned beneath it.
import type { Block } from '@redline/diff-core';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BlockText, SideText } from './RedlineView.tsx';
import { DocPane, blockTops, markCurrent, openAtFound, type DocItem, type DocLayout, type PageComments } from './Pages.tsx';

export interface DraftView {
  name: string;
  layout: DocLayout;
}

/** Asks a view to bring a block into sight; `nonce` repeats the request for the same block. */
export interface Focus {
  block: number;
  nonce: number;
  /** Jump there rather than glide (switching from Edit: the page should not move). */
  instant?: boolean;
  /** Where the block's top goes, in px from the desk's top; a third of the way down when not given. */
  offset?: number;
  /** The very top of the desk instead, wherever the block is (Anchor's `top`). */
  top?: boolean;
  /** Come for this block in particular (Anchor's `found`): in the middle of the desk, and lit the first time. */
  found?: boolean;
}

/** Requests whose block has been lit: stacked again after side by side, it isn't lit again. */
const lit = new WeakSet<Focus>();

/** The desk scroll that puts a block at `y` where `focus` asks for it. */
const focusTop = (desk: HTMLElement, y: number, focus: Focus) => (focus.top ? 0 : y - (focus.offset ?? desk.clientHeight * FOCUS_LINE));
const behaviorOf = (focus: Focus): ScrollBehavior => (focus.instant ? 'instant' : glide());

/** A click on a changed paragraph picks that change. */
function pickTarget(target: EventTarget | null): number | null {
  const el = target instanceof Element ? target.closest('.doc-page .doc-p.changed[data-block]') : null;
  return el ? Number(el.getAttribute('data-block')) : null;
}

type Side = 'original' | 'revised';

function sideItems(blocks: Block[], side: Side): DocItem[] {
  return blocks.flatMap((block, i) => {
    const index =
      side === 'original'
        ? 'originalIndex' in block ? block.originalIndex : null
        : 'revisedIndex' in block ? block.revisedIndex : null;
    if (index === null) return [];
    // An edited paragraph's alignment is the revised draft's; the original's side shows it too.
    return [{ block: i, number: index + 1, changed: block.kind !== 'equal', align: block.align, content: <SideText block={block} side={side} /> }];
  });
}

/** Where the reader's eye is in a desk: a third of the way down. */
const FOCUS_LINE = 0.3;

/** Glide to a paragraph, or jump there under the system's reduce-motion setting. */
const glide = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

export function SideBySideView({
  blocks,
  original,
  revised,
  focus,
  current,
  onPick,
  comments,
}: {
  blocks: Block[];
  /** The revised draft's, beside its pages. */
  comments?: PageComments;
  original: DraftView;
  revised: DraftView;
  focus: Focus | null;
  /** The change being reviewed: stays lit in both drafts. */
  current: number | null;
  onPick: (block: number) => void;
}) {
  const left = useMemo(() => sideItems(blocks, 'original'), [blocks]);
  const right = useMemo(() => sideItems(blocks, 'revised'), [blocks]);
  const desks = useRef<[HTMLDivElement | null, HTMLDivElement | null]>([null, null]);
  const rootRef = useRef<HTMLDivElement>(null);
  // How often each pane has (re)paginated or rescaled: positions are known once both have.
  const [paged, setPaged] = useState<[number, number]>([0, 0]);
  const ready = paged[0] > 0 && paged[1] > 0;

  // Matching paragraphs (present in both drafts) as [y in left desk, y in right desk], in order. Scrolling one desk
  // moves the other so the same text sits at the same height; between matches the position is interpolated, so a
  // paragraph only one draft has simply takes up its own room.
  const anchors = useRef<[number, number][]>([]);
  useEffect(() => {
    const [a, b] = desks.current;
    if (!a || !b) return;
    const ta = blockTops(a);
    const tb = blockTops(b);
    const pairs: [number, number][] = [[0, 0]];
    blocks.forEach((block, i) => {
      if (block.kind !== 'equal' && block.kind !== 'modify') return;
      const ya = ta.get(i);
      const yb = tb.get(i);
      const last = pairs.at(-1)!;
      if (ya !== undefined && yb !== undefined && ya > last[0] && yb > last[1]) pairs.push([ya, yb]);
    });
    pairs.push([a.scrollHeight, b.scrollHeight]);
    anchors.current = pairs;
  }, [paged, blocks]);

  // A desk moved by the other one fires a scroll event of its own; this ignores exactly that one.
  const expected = useRef<[number | null, number | null]>([null, null]);
  function follow(from: 0 | 1) {
    const to = from === 0 ? 1 : 0;
    const src = desks.current[from];
    const dst = desks.current[to];
    if (!src || !dst) return;
    const own = expected.current[from];
    if (own !== null && Math.abs(src.scrollTop - own) < 2) {
      expected.current[from] = null;
      return;
    }
    expected.current[from] = null;
    const y = src.scrollTop + src.clientHeight * FOCUS_LINE;
    const pairs = anchors.current;
    let k = 0;
    while (k < pairs.length - 2 && pairs[k + 1]![from] <= y) k++;
    const p = pairs[k]!;
    const q = pairs[k + 1] ?? p;
    const t = q[from] > p[from] ? Math.min(1, Math.max(0, (y - p[from]) / (q[from] - p[from]))) : 0;
    const target = p[to] + t * (q[to] - p[to]) - dst.clientHeight * FOCUS_LINE;
    const before = dst.scrollTop;
    dst.scrollTop = target;
    if (dst.scrollTop !== before) expected.current[to] = dst.scrollTop;
  }

  // Bring a block into sight, in the revised draft if it's there, else the original; the other desk follows.
  // Before paint, so an instant focus is already in place on the first frame.
  useLayoutEffect(() => {
    if (!focus || !ready) return;
    const [a, b] = desks.current;
    const main = b && blockTops(b).has(focus.block) ? b : a;
    const y = main && blockTops(main).get(focus.block);
    if (!main || y == null) return;
    main.scrollTo({ top: focusTop(main, y, focus), behavior: behaviorOf(focus) });
  }, [focus, ready]);

  // Pages are redrawn when they repaginate, so the mark is set again then too.
  useLayoutEffect(() => {
    if (rootRef.current) markCurrent(rootRef.current, current);
  }, [current, paged]);

  // Pointing at a paragraph lights up its counterpart in the other draft.
  const hovered = useRef<string | null>(null);
  function link(target: EventTarget | null) {
    const root = rootRef.current;
    if (!root) return;
    const el = target instanceof Element ? target.closest('.doc-page .doc-p[data-block]') : null;
    const block = el?.getAttribute('data-block') ?? null;
    if (block === hovered.current) return;
    for (const old of root.querySelectorAll('.doc-p.linked')) old.classList.remove('linked');
    hovered.current = block;
    if (block !== null) for (const p of root.querySelectorAll(`.doc-page .doc-p[data-block="${block}"]`)) p.classList.add('linked');
  }

  return (
    <div
      className="viewer"
      ref={rootRef}
      onMouseOver={(e) => link(e.target)}
      onMouseLeave={() => link(null)}
      onClick={(e) => {
        const block = pickTarget(e.target);
        if (block !== null) onPick(block);
      }}
    >
      <DocPane
        name={original.name}
        role="Original"
        layout={original.layout}
        items={left}
        scrollRef={(el) => (desks.current[0] = el)}
        onPaged={() => setPaged(([l, r]) => [l + 1, r])}
        onScroll={() => follow(0)}
      />
      <DocPane
        name={revised.name}
        role="Revised"
        layout={revised.layout}
        items={right}
        scrollRef={(el) => (desks.current[1] = el)}
        onPaged={() => setPaged(([l, r]) => [l, r + 1])}
        onScroll={() => follow(1)}
        comments={comments && { ...comments, start: true }}
      />
    </div>
  );
}

export function StackView({
  blocks,
  revised,
  under,
  focus,
  current,
  onPick,
  comments,
}: {
  blocks: Block[];
  /** The revised draft's, beside its pages. */
  comments?: PageComments;
  revised: DraftView;
  /** The page beneath: the original's first page. */
  under: ReactNode;
  focus: Focus | null;
  current: number | null;
  onPick: (block: number) => void;
}) {
  const items = useMemo<DocItem[]>(
    () =>
      blocks.map((block, i) => ({
        block: i,
        number: 'revisedIndex' in block ? block.revisedIndex + 1 : null,
        changed: block.kind !== 'equal',
        align: block.align,
        content: <BlockText block={block} />,
      })),
    [blocks],
  );
  const desk = useRef<HTMLDivElement | null>(null);
  const [paged, setPaged] = useState(0);

  useLayoutEffect(() => {
    const d = desk.current;
    if (!focus || paged === 0 || !d) return;
    const y = blockTops(d).get(focus.block);
    if (y === undefined) return;
    d.scrollTo({ top: focusTop(d, y, focus), behavior: behaviorOf(focus) });
    if (!focus.found) return;
    openAtFound(d, focus.block, !lit.has(focus));
    lit.add(focus);
  }, [focus, paged > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (desk.current) markCurrent(desk.current, current);
  }, [current, paged]);

  return (
    <div
      className="viewer single stack"
      onClick={(e) => {
        const block = pickTarget(e.target);
        if (block !== null) onPick(block);
      }}
    >
      <DocPane
        name={revised.name}
        role="Redline"
        layout={revised.layout}
        items={items}
        scrollRef={(el) => (desk.current = el)}
        onPaged={() => setPaged((n) => n + 1)}
        under={under}
        gutter={56}
        comments={comments}
      />
    </div>
  );
}
