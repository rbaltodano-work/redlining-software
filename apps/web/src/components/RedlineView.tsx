// The diff engine's change model as marked-up text: insertions as <ins>, deletions as <del>.
import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { runsOf, type Block, type TextRun } from '@redline/diff-core';

/**
 * The changes' entrance (ReviewPage): each change draws in as it scrolls into view. Those on screen when the review
 * opens play one after another, `delays[block]` ms after `t0` (performance.now() when the review opened); one reached
 * later plays as it comes into view, a beat after any others reached at the same time. When each mark started is kept
 * in `started` (by block, then part), so a page drawn again later (paginated, resized) carries on where it was instead
 * of starting over.
 */
export interface Reveal {
  t0: number;
  delays: Map<Block, number>;
  started: WeakMap<Block, Map<string, number>>;
  /** When the most recently reached mark starts, to space out marks reached together. */
  last: { at: number };
}
export const RevealContext = createContext<Reveal | null>(null);

/** How far into the entrance a delay (ms after t0) is now, as a CSS animation-delay. */
export const revealDelay = (reveal: Reveal, delay: number) => `${Math.round(reveal.t0 + delay - performance.now())}ms`;

/** Gap between marks that come into view together. */
const REVEAL_GAP = 60;

// One observer for every mark waiting to be reached.
const waiting = new Map<Element, () => void>();
let observer: IntersectionObserver | null = null;
function watch(el: Element, onReach: () => void) {
  if (typeof IntersectionObserver === 'undefined') return onReach();
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const reach = waiting.get(e.target);
        waiting.delete(e.target);
        observer!.unobserve(e.target);
        reach?.();
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  waiting.set(el, onReach);
  observer.observe(el);
  return () => {
    waiting.delete(el);
    observer?.unobserve(el);
  };
}

/** When this mark's entrance starts (performance.now() time), or null until it's been scrolled into view. */
function useStart(reveal: Reveal | null, block: Block, part: string) {
  const ref = useRef<HTMLModElement>(null);
  const known = () => reveal?.started.get(block)?.get(part) ?? null;
  const [start, setStart] = useState<number | null>(known);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!reveal || !el || known() !== null) return;
    if (el.closest('.measure')) return; // the invisible layout copy (Pages.tsx) is never seen
    return watch(el, () => {
      const now = performance.now();
      const at = Math.max(reveal.t0 + (reveal.delays.get(block) ?? 0), now, reveal.last.at + REVEAL_GAP);
      reveal.last.at = at;
      let parts = reveal.started.get(block);
      if (!parts) reveal.started.set(block, (parts = new Map()));
      parts.set(part, at);
      setStart(at);
    });
  }, [reveal, block, part]); // eslint-disable-line react-hooks/exhaustive-deps
  return [ref, start] as const;
}

/** Text with character formatting, as spans (app.css "fmt"): bold, italic and underline as classes; a run's own font
 * and size inline; its colour as --run-color (class "c"), which inserted and deleted text leave for the redline's. */
type Part = { text: string; runs?: TextRun[] };
const fmtClass = (r: TextRun) => [r.bold && 'b', r.italic && 'i', r.underline && 'u', r.strike && 's', r.color && 'c'].filter(Boolean).join(' ');
export function runStyle(r: TextRun): CSSProperties | undefined {
  if (!r.font && !r.sizePt && !r.color) return undefined;
  return {
    ...(r.font && { fontFamily: `"${r.font.replace(/["\\;]/g, '')}", var(--doc-font)` }),
    ...(r.sizePt && { fontSize: `${r.sizePt}pt` }),
    ...(r.color && { '--run-color': `#${r.color}` }),
  } as CSSProperties;
}
export function Styled({ part }: { part: Part }) {
  if (!part.runs) return <>{part.text}</>;
  return (
    <>
      {runsOf(part).map((r, i) => {
        const c = fmtClass(r);
        const st = runStyle(r);
        return c || st ? <span key={i} className={c ? `fmt ${c}` : 'fmt'} style={st}>{r.text}</span> : r.text;
      })}
    </>
  );
}

/** Characters [start, end) of formatted runs. */
function sliceRuns(runs: TextRun[], start: number, end: number): TextRun[] {
  const out: TextRun[] = [];
  let at = 0;
  for (const r of runs) {
    const from = Math.max(start, at);
    const to = Math.min(end, at + r.text.length);
    if (to > from) out.push({ ...r, text: r.text.slice(from - at, to - at) });
    at += r.text.length;
  }
  return out;
}

/**
 * A change, highlighted. Spaces at its ends stay outside the highlight, so it reads as a tidy pill. During the entrance
 * (`mark-in`) the highlight draws in from the left; a deletion's strike draws with it, and an insertion's words scale
 * in one after another. Until it's scrolled into view it waits at the entrance's first frame (`waiting`).
 */
function Mark({ kind, part, block, partKey }: { kind: 'insert' | 'delete'; part: Part; block: Block; partKey: string }) {
  // A paragraph moved, not added or removed, is marked as a move (app.css .moved).
  const moved = (block.kind === 'insert' && block.movedFrom !== undefined) || (block.kind === 'delete' && block.movedTo !== undefined);
  const reveal = useContext(RevealContext);
  const animated = !!reveal && reveal.delays.has(block);
  const [ref, start] = useStart(animated ? reveal : null, block, partKey);
  const { text } = part;
  const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  // Spaces taken out are drawn as plain ones, but are no part of the draft (pageText.ts).
  const gap = (s: string | undefined) => (s && kind === 'delete' ? <span data-gone="">{s}</span> : s);
  if (!core) return <>{gap(text)}</>;
  const coreRuns = sliceRuns(runsOf(part), lead!.length, lead!.length + core.length);
  const inner = <Styled part={{ text: core, runs: part.runs && coreRuns }} />;
  if (!animated) {
    const cls = moved ? 'moved' : undefined;
    const mark: ReactNode = kind === 'insert' ? <ins className={cls}>{inner}</ins> : <del className={cls}>{inner}</del>;
    return <>{gap(lead)}{mark}{gap(trail)}</>;
  }
  // Words, each in its run's formatting, numbered for their turn to come in.
  let w = 0;
  const words = coreRuns.flatMap((r, ri) =>
    r.text.split(/(\s+)/).map((piece, j) => {
      if (piece === '') return null;
      const c = fmtClass(r);
      const st = runStyle(r);
      if (j % 2) return c || st ? <span key={`${ri}.${j}`} className={c ? `fmt ${c}` : 'fmt'} style={st}>{piece}</span> : piece;
      return (
        <span key={`${ri}.${j}`} className={c || st ? `w fmt ${c}` : 'w'} style={{ ...st, '--w': w++ } as CSSProperties}>
          {piece}
        </span>
      );
    }),
  );
  const style = { '--d': start === null ? '0ms' : `${Math.round(start - performance.now())}ms`, '--ws': `${Math.min(40, 360 / Math.max(1, w))}ms` } as CSSProperties;
  const className = [start === null ? 'mark-in waiting' : 'mark-in', moved && 'moved'].filter(Boolean).join(' ');
  const mark =
    kind === 'insert' ? (
      <ins ref={ref} className={className} style={style}>
        {words}
      </ins>
    ) : (
      <del ref={ref} className={className} style={style}>{inner}</del>
    );
  return <>{gap(lead)}{mark}{gap(trail)}</>;
}

/** Inline: both drafts in one text. */
export function BlockText({ block }: { block: Block }) {
  switch (block.kind) {
    case 'equal':
      return <Styled part={block} />;
    case 'insert':
      return <Mark kind="insert" part={block} block={block} partKey="i" />;
    case 'delete':
      return <Mark kind="delete" part={block} block={block} partKey="d" />;
    case 'modify':
      return (
        <>
          {block.segments.map((s, i) =>
            s.kind === 'equal' ? <Styled key={i} part={s} /> : <Mark key={i} kind={s.kind} part={s} block={block} partKey={`${i}`} />,
          )}
        </>
      );
  }
}

/** One side of a block: the original (with its deletions marked) or the revised (with its insertions). */
export function SideText({ block, side }: { block: Block; side: 'original' | 'revised' }) {
  switch (block.kind) {
    case 'equal':
      return <Styled part={block} />;
    case 'insert':
      return side === 'revised' ? <Mark kind="insert" part={block} block={block} partKey="i" /> : null;
    case 'delete':
      return side === 'original' ? <Mark kind="delete" part={block} block={block} partKey="d" /> : null;
    case 'modify':
      return (
        <>
          {block.segments.map((s, i) => {
            if (s.kind === 'equal') return <Styled key={i} part={s} />;
            if (side === 'original') return s.kind === 'delete' ? <Mark key={i} kind="delete" part={s} block={block} partKey={`${i}`} /> : null;
            return s.kind === 'insert' ? <Mark key={i} kind="insert" part={s} block={block} partKey={`${i}`} /> : null;
          })}
        </>
      );
  }
}
