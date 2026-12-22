// Compare's hover card: Triage's card for a change (ChangeCard.tsx), brought up beside the list of changed sections. A
// section's name shows every change in it, an unfolded change just its own. It goes as the list scrolls or a row is
// pressed, so the page the change was opened on is clear to read.
import { triageChanges, type ChangeSummary, type TriageItem } from '@redline/diff-core';
import { createContext, use, useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import type { Run } from '../../model.ts';
import { KIND_COLOR } from '../Changes.tsx';
import { docVars } from '../Pages.tsx';
import { useTipPresence } from '../tipPresence.ts';
import { formatCount, plural } from '../ui.tsx';
import { ChangeCard, ChangeText, Peek, Signals } from './ChangeCard.tsx';

/** What to show, and the row it stands beside. */
interface Peeked {
  title: string;
  changes: ChangeSummary[];
  row: HTMLElement;
}
interface Peeks {
  show: (peeked: Peeked) => void;
  /** The pointer is over a row, at (x, y). */
  over: (peeked: Peeked, x: number, y: number) => void;
  /** The pointer, or the keyboard, has left a row. */
  out: () => void;
  press: (row: HTMLElement, x: number, y: number) => void;
  hide: () => void;
}
const PeekContext = createContext<Peeks | null>(null);

/** Changes written out in one section's card; the rest are counted. */
const IN_CARD = 4;
/** How long the pointer can be between two rows before the card goes, as in Triage (ms). */
const LINGER = 90;
/** How far the pointer must move after a press before a card comes up again: rows shift under it as a section unfolds. */
const NUDGE = 6;

/** Holds the card for the rows inside. It keeps its own state, so going from row to row redraws only the card. `off`
 * puts it away (the lens being left). */
export function ChangePeeks({ run, flags, off, children }: { run: Run; flags: Map<number, { note?: string }>; off: boolean; children: ReactNode }) {
  const host = useRef<(next: (was: Peeked | null) => Peeked | null) => void>(() => {});
  const timer = useRef(0);
  const peeks = useMemo<Peeks>(() => {
    // Where a row was pressed, until the pointer moves off it.
    let pressed: { row: HTMLElement; x: number; y: number } | null = null;
    const show = (p: Peeked) => {
      window.clearTimeout(timer.current);
      host.current((was) => (was?.row === p.row ? was : p));
    };
    const hide = () => {
      window.clearTimeout(timer.current);
      host.current(() => null);
    };
    return {
      show,
      over: (p, x, y) => {
        if (pressed && (p.row === pressed.row || Math.hypot(x - pressed.x, y - pressed.y) < NUDGE)) return;
        pressed = null;
        show(p);
      },
      out: () => {
        // Off the pressed row by the pointer moving, not by the row moving: the press is done with once another row, or
        // this one again, is reached at some distance from it.
        if (pressed) pressed.row = document.body;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(hide, LINGER);
      },
      press: (row, x, y) => {
        pressed = { row, x, y };
        hide();
      },
      hide,
    };
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <PeekContext value={peeks}>
      {children}
      <Host run={run} flags={flags} off={off} host={host} />
    </PeekContext>
  );
}

function Host({ run, flags, off, host }: { run: Run; flags: Map<number, { note?: string }>; off: boolean; host: RefObject<(next: (was: Peeked | null) => Peeked | null) => void> }) {
  const [peeked, setPeeked] = useState<Peeked | null>(null);
  host.current = setPeeked;
  const items = useMemo(() => new Map(triageChanges(run.redline, run.revised.doc).items.map((i) => [i.summary.block, i])), [run.redline, run.revised.doc]);
  const vars = useMemo(() => docVars(run.revised.layout), [run.revised.layout]);
  const { shown, leaving } = useTipPresence(off ? null : peeked);
  // The list scrolling takes the row out from beside the card.
  const list = peeked?.row.closest('.sec-list');
  useEffect(() => {
    if (!list) return;
    const gone = () => setPeeked(null);
    list.addEventListener('scroll', gone, { passive: true });
    return () => list.removeEventListener('scroll', gone);
  }, [list]);
  if (!shown) return null;

  const { title, changes, row } = shown;
  // An edit that changed no words isn't in Triage's list: it touches nothing.
  const itemOf = (s: ChangeSummary): TriageItem => items.get(s.block) ?? { summary: s, signals: [], weight: 0 };
  const pushed = changes.filter((c) => flags.has(c.block));
  const notes = pushed.map((c) => flags.get(c.block)?.note).filter(Boolean);
  return (
    <Peek row={row} side="right" style={vars} closing={leaving} onClosed={() => {}}>
      {changes.length === 1 ? (
        <ChangeCard item={itemOf(changes[0]!)} blocks={run.redline.blocks} context={false} onContext={() => {}} />
      ) : (
        <SectionCard title={title} items={changes.map(itemOf)} run={run} />
      )}
      {pushed.length > 0 && <p className="tri-peek-note">{notes.length ? notes.join('\n') : 'Pushed back in Triage'}</p>}
    </Peek>
  );
}

/** A section with several changes: its name, what they touch between them, and each paragraph marked up. */
function SectionCard({ title, items, run }: { title: string; items: TriageItem[]; run: Run }) {
  const kinds = new Set(items.map((i) => i.summary.kind));
  const moved = items.every((i) => i.summary.moved);
  const color = moved ? 'var(--t-purple-dot)' : KIND_COLOR[kinds.size === 1 ? items[0]!.summary.kind : 'modify'];
  const signals = [...new Map(items.flatMap((i) => i.signals).map((g) => [JSON.stringify(g), g])).values()];
  return (
    <>
      <header className="tri-card-head">
        <span className="change-kind" style={{ '--c': color } as CSSProperties} aria-hidden="true" />
        <h3 className="tri-card-title">{title}</h3>
        <span className="mini-tag">{plural(items.length, 'change')}</span>
      </header>
      <Signals signals={signals} />
      <div className="tri-text several">
        {items.slice(0, IN_CARD).map(({ summary: s }) => (
          <ChangeText key={s.block} s={s} block={run.redline.blocks[s.block]!} />
        ))}
      </div>
      {items.length > IN_CARD && <p className="tri-peek-more">and {formatCount(items.length - IN_CARD)} more</p>}
    </>
  );
}

/** Handlers that bring up the card for `changes` while their row is pointed at or reached with the keyboard. The card is
 * for the eye: the row's own label says what it is to a screen reader. */
export function usePeek() {
  const peeks = use(PeekContext);
  return (title: string, changes: ChangeSummary[]) => {
    const over = (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && !e.buttons) peeks?.over({ title, changes, row: e.currentTarget }, e.clientX, e.clientY);
    };
    return {
      onPointerEnter: over,
      onPointerMove: over,
      onPointerLeave: () => peeks?.out(),
      onPointerDown: (e: PointerEvent<HTMLElement>) => peeks?.press(e.currentTarget, e.clientX, e.clientY),
      onFocus: (e: FocusEvent<HTMLElement>) => e.currentTarget.matches(':focus-visible') && peeks?.show({ title, changes, row: e.currentTarget }),
      onBlur: () => peeks?.out(),
      // Opened by the keyboard: the page is what to read now.
      onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && peeks?.hide(),
    };
  };
}
