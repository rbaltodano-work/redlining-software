// A change as a card, as Triage deals them: where it is, its kind, what makes it matter and the paragraph marked up. And
// Peek, which brings such a card up beside a list while a row of it is hovered (Triage's columns, Compare's sections).
import type { Block, ChangeSummary, Signal, TriageItem } from '@redline/diff-core';
import { ChevronDown } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { KIND_COLOR, KIND_LABEL, NOISE_LABEL } from '../Changes.tsx';
import { BlockText, SideText } from '../RedlineView.tsx';
import { formatCount, plural } from '../ui.tsx';

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A duration token in ms. */
export function cssMs(token: string, fallback: number): number {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token));
  return Number.isFinite(v) ? v : fallback;
}

/** How wide a card brought up beside a list is, at most; and the least room beside it worth putting it there. */
const PEEK_W = 440;
const PEEK_MIN = 300;

/** A change's card, brought up beside the list its row is in as the row is hovered: a column of Triage's, or Compare's
 *  list. It is level with the row (kept on the screen); with no room to the side (the list above or under the page), it
 *  comes up over the row instead. */
export function Peek({ row, side, style, closing, onClosed, children }: {
  row: HTMLElement;
  /** Which side of the list it comes up on. */
  side: 'left' | 'right';
  style: CSSProperties;
  /** Closing: it stays where it is, shrinking a little as it fades, as a pop-up does, then goes (onClosed). */
  closing: boolean;
  onClosed: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const placed = useRef(false);
  // Gone when its closing ends; by the clock too, in case that end never comes (a page in the background).
  const closed = useRef(onClosed);
  closed.current = onClosed;
  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => closed.current(), cssMs('--t-popup', 200) + 80);
    return () => window.clearTimeout(t);
  }, [closing]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || closing) return;
    // Level with the row, but a set distance from the list's edge: a long row can run past its list, and the card
    // keeps to the list, not to where the row's text ends.
    const r = row.getBoundingClientRect();
    const col = (row.closest('.tri-col, .sec-list') ?? row).getBoundingClientRect();
    const gap = 18;
    const edge = 16;
    const room = side === 'right' ? window.innerWidth - col.right - gap - edge : col.left - gap - edge;
    const beside = room >= PEEK_MIN;
    const w = Math.min(PEEK_W, beside ? room : window.innerWidth - edge * 2);
    el.style.width = `${w}px`;
    const h = el.offsetHeight;
    let left: number;
    let top: number;
    if (beside) {
      left = side === 'right' ? col.right + gap : col.left - gap - w;
      top = r.top + r.height / 2 - h / 2;
    } else {
      left = (window.innerWidth - w) / 2;
      top = r.top - gap - h >= edge ? r.top - gap - h : r.bottom + gap;
    }
    top = Math.max(edge, Math.min(top, window.innerHeight - h - edge));
    // It grows from (and shrinks back toward) the list's side, level with the row.
    el.style.transformOrigin = beside ? `${side === 'right' ? '0%' : '100%'} ${Math.round(r.top + r.height / 2 - top)}px` : '';
    // Placed where it first comes up, then glides from row to row.
    if (!placed.current) el.style.transition = 'none';
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    if (!placed.current) {
      void el.offsetHeight;
      el.style.transition = '';
      placed.current = true;
    }
  });
  return createPortal(
    <article
      ref={ref}
      className={`tri-card tri-peek ${side}${closing ? ' leaving' : ''}`}
      style={{ ...style, '--depth': 0 } as CSSProperties}
      aria-hidden="true"
      inert
      onAnimationEnd={(e) => closing && e.target === e.currentTarget && onClosed()}
    >
      {children}
    </article>,
    document.body,
  );
}

/** One change: where, its kind, what it touches, and the paragraph marked up; the clauses either side on request. */
export function ChangeCard({ item, blocks, context, onContext }: { item: TriageItem; blocks: Block[]; context: boolean; onContext: () => void }) {
  const s = item.summary;
  const block = blocks[s.block]!;
  const near = (step: number) => {
    for (let i = s.block + step; i >= 0 && i < blocks.length; i += step) {
      const b = blocks[i]!;
      if (b.kind !== 'delete') return b;
    }
    return null;
  };
  // Always there, folded shut until asked for, so they open and close rather than appear (workspace.css .tri-near-fold).
  const before = near(-1);
  const after = near(1);
  const nearFold = (b: Block) => (
    <div className={context ? 'fold tri-near-fold' : 'fold out tri-near-fold'} aria-hidden={!context || undefined} inert={!context}>
      <div className="fold-inner">
        <p className="tri-near">
          <SideText block={b} side="revised" />
        </p>
      </div>
    </div>
  );
  return (
    <>
      <header className="tri-card-head">
        <span className="change-kind" style={{ '--c': s.moved ? 'var(--t-purple-dot)' : KIND_COLOR[s.kind] } as CSSProperties} aria-hidden="true" />
        <h3 className="tri-card-title">{s.clause ?? `Paragraph ${formatCount(s.paragraph)}`}</h3>
        <span className="mini-tag">{s.moved ? (s.kind === 'insert' ? 'Moved here' : 'Moved away') : s.noise ? NOISE_LABEL[s.noise] : KIND_LABEL[s.kind]}</span>
      </header>
      <Signals signals={item.signals} />
      <div className="tri-text">
        {before && nearFold(before)}
        <ChangeText s={s} block={block} />
        {after && nearFold(after)}
      </div>
      <button className="text-btn tri-context" onClick={onContext} aria-expanded={context}>
        <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
        {context ? 'Hide the clauses around it' : 'Show the clauses around it'}
      </button>
    </>
  );
}

/** A change's paragraph, marked up as on the page. */
export function ChangeText({ s, block }: { s: ChangeSummary; block: Block }) {
  return (
    <p className="tri-para">
      {s.moved ? (
        <>
          <span className="tri-moved-note">
            {s.kind === 'insert' ? `From paragraph ${formatCount(s.moved.paragraph)} of the earlier draft` : `To paragraph ${formatCount(s.moved.paragraph)} of the later draft`}
          </span>
          <SideText block={block} side={s.kind === 'insert' ? 'revised' : 'original'} />
        </>
      ) : (
        <BlockText block={block} />
      )}
    </p>
  );
}

/** What a change touches: a defined term, money, time, risk. */
export function Signals({ signals }: { signals: Signal[] }) {
  if (signals.length === 0) return null;
  return (
    <ul className="tri-signals" aria-label="What it touches">
      {signals.map((g, i) => (
        <li key={i} className={`tri-signal ${g.kind}${g.kind === 'definition' && g.change === 'removed' ? ' warn' : ''}`}>
          {signalText(g)}
        </li>
      ))}
    </ul>
  );
}

function signalText(g: Signal): ReactNode {
  switch (g.kind) {
    case 'definition': {
      const uses = g.uses === 0 ? 'used nowhere else' : `used in ${plural(g.uses, 'other paragraph')}`;
      if (g.change === 'removed') return <>No longer defines “{g.term}”, {g.uses ? `still ${uses}` : uses}</>;
      if (g.change === 'changed') return <>Changes what “{g.term}” means, {uses}</>;
      return <>Defines “{g.term}”, {uses}</>;
    }
    case 'term':
      return <>Brings in “{g.term}”{g.definedIn ? <>, defined in {g.definedIn}</> : null}</>;
    case 'money':
      return 'Money';
    case 'time':
      return 'Time or dates';
    case 'risk':
      return 'Liability or risk';
    case 'modal':
      return <>“{g.from}” becomes “{g.to}”</>;
  }
}
