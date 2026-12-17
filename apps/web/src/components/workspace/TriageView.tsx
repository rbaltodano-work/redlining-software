// The Triage lens: a round's changes as a deck of cards, one at a time, to sort before reading them properly. Each card
// is one change, marked up as on the page, with what makes it matter (a defined term it touches, money, time, risk, an
// obligation loosened). The draft's name is above the deck and the progress under it; either side a column gathers
// what has been sorted: Flagged on the left, Fine on the right.
//
// Drag the card toward a side (or press ← or →): it trails the pointer a little, as the timeline's card does, and once
// far enough that side lights up with its name and icon; let go and the card drops into its column. A card in a column
// can be dragged back to the deck or across to the other column, or moved with its buttons. The weightiest changes
// come first; edits that change no words come last, together, to pass in one go.
//
// Sorting is not reviewing: a change passed here stays unticked in Compare. What is flagged opens in Compare, where it
// is read in full.
import { triageChanges, type Block, type ChangeSummary, type Signal, type TriageItem } from '@redline/diff-core';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Flag, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ProjectDraft, Run, TriageMark } from '../../model.ts';
import { ChangeRow, KIND_COLOR, KIND_LABEL, NOISE_LABEL } from '../Changes.tsx';
import { docVars } from '../Pages.tsx';
import { BlockText, SideText } from '../RedlineView.tsx';
import { useLeave, type Anchor, type LensRef } from '../SidePanel.tsx';
import { formatCount, plural } from '../ui.tsx';

type Mark = TriageMark['mark'];
/** Where a card can be dropped: a column, or back on the deck. */
type Zone = Mark | 'deck';

/** A card of the deck: one change, or every edit that changed no words. */
type Card = { id: string; blocks: number[] } & ({ type: 'change'; item: TriageItem } | { type: 'quiet'; summaries: ChangeSummary[] });

/** Cards drawn under the top one (whole, so the next is ready when the top one goes). */
const UNDER = 2;
/** How much of the gap to the pointer a dragged card closes each frame: it trails, as the timeline's card does. */
const FOLLOW = 0.2;
/** How much of the pointer's up-and-down the card follows. */
const LIFT = 0.8;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function TriageView({
  run,
  revised,
  numbers,
  lens,
  onMark,
  onOpen,
}: {
  run: Run;
  /** The later draft, for its name and page layout (the card is set in its font). */
  revised: ProjectDraft;
  numbers: { original: number; revised: number };
  lens: LensRef;
  /** Marks changes (null puts them back on the deck), with a note for a flag. */
  onMark: (blocks: number[], mark: Mark | null, note?: string) => void;
  /** Opens a change in Compare, to read it properly. */
  onOpen: (block: number) => void;
}) {
  const plan = useMemo(() => triageChanges(run.redline, run.revised.doc), [run.redline, run.revised.doc]);
  const deck = useMemo<Card[]>(() => {
    const cards: Card[] = plan.items.map((item) => ({ id: `c${item.summary.block}`, type: 'change', item, blocks: [item.summary.block] }));
    if (plan.quiet.length) cards.push({ id: 'quiet', type: 'quiet', summaries: plan.quiet, blocks: plan.quiet.map((s) => s.block) });
    return cards;
  }, [plan]);
  const marks = useMemo(() => new Map((run.triage ?? []).map((m) => [m.block, m])), [run.triage]);
  const markOf = (c: Card): TriageMark | undefined => {
    const all = c.blocks.map((b) => marks.get(b));
    return all.every(Boolean) ? (all.find((m) => m!.mark === 'flag') ?? all[0]) : undefined;
  };
  const at = deck.findIndex((c) => !markOf(c));
  const done = at === -1;
  const sorted = deck.filter((c) => markOf(c)).length;
  // Each column in the order its cards went in, the latest at the top.
  const order = useRef<string[]>([]);
  const column = (m: Mark) =>
    deck
      .filter((c) => markOf(c)?.mark === m)
      .sort((a, b) => order.current.indexOf(b.id) - order.current.indexOf(a.id));
  const flagged = column('flag');
  const fine = column('fine');
  const top = done ? null : deck[at]!;

  const root = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  // The side a card is heading for, and whether it is far enough to drop there.
  const [aim, setAim] = useState<{ zone: Zone; armed: boolean } | null>(null);
  const aimRef = useRef(aim);
  const aimAt = (next: { zone: Zone; armed: boolean } | null) => {
    const was = aimRef.current;
    if (was?.zone === next?.zone && was?.armed === next?.armed) return;
    aimRef.current = next;
    setAim(next);
  };
  // Cards on their way into a column: copies, flying, while the deck has already moved on to the next card, so the
  // next can be sorted at once. Each goes when its flight ends.
  const [flying, setFlying] = useState<{ key: number; card: Card; note: string; from: { x: number; y: number }; to: { x: number; y: number } }[]>([]);
  const flights = useRef(0);
  // Sent by a flight: its row in the column comes in as the flight lands.
  const landing = useRef(new Set<string>());
  const [back, setBack] = useState<{ id: string; from: { x: number; y: number } } | null>(null);
  const [note, setNote] = useState('');
  const [context, setContext] = useState(false);
  useEffect(() => {
    setNote('');
    setContext(false);
  }, [top?.id]);

  /** From the middle of the deck to the top of a column (or off that side, where the columns are under the deck). */
  function towards(m: Mark): { x: number; y: number } {
    const d = deckRef.current?.getBoundingClientRect();
    const col = root.current?.querySelector<HTMLElement>(`.tri-col.${m} .tri-zone`);
    const c = col?.getBoundingClientRect();
    if (!d || !c || c.width === 0 || c.top > d.bottom) return { x: (m === 'fine' ? 1 : -1) * window.innerWidth * 0.7, y: 40 };
    return { x: c.left + c.width / 2 - (d.left + d.width / 2), y: c.top + c.height / 2 - (d.top + d.height / 2) };
  }
  /** How far a card is dragged before it will drop into a column. */
  const threshold = () => Math.max(90, Math.min(200, (deckRef.current?.offsetWidth ?? 600) * 0.3));

  /** Sorts the top card at once (the next is up straight away) and sends a copy of it flying into its column. */
  function send(mark: Mark, from = { x: 0, y: 0 }) {
    if (!top) return;
    const card = top;
    const keep = mark === 'flag' && note.trim() ? note.trim() : undefined;
    order.current = [...order.current.filter((id) => id !== card.id), card.id];
    onMark(card.blocks, mark, keep);
    if (still()) return;
    const key = ++flights.current;
    landing.current.add(card.id);
    setFlying((f) => [...f, { key, card, note, from, to: towards(mark) }]);
    aimAt({ zone: mark, armed: true });
    window.setTimeout(() => {
      setFlying((f) => f.filter((x) => x.key !== key));
      // The column stays lit until the last card sent lands, unless something else is being dragged meanwhile.
      if (key === flights.current && !drag.current && !carry.current?.on) aimAt(null);
    }, cssMs('--t-move', 380) + 40);
  }

  /** A card out of a column: back onto the deck (where it comes in from that column), or into the other column. */
  function move(card: Card, to: Zone) {
    const from = markOf(card)?.mark;
    if (!from || to === from) return;
    landing.current.delete(card.id);
    if (to === 'deck') {
      if (!still()) setBack({ id: card.id, from: towards(from) });
      onMark(card.blocks, null);
    } else {
      order.current = [...order.current.filter((id) => id !== card.id), card.id];
      onMark(card.blocks, to, to === 'flag' ? markOf(card)?.note : undefined);
    }
  }
  /** The last card sorted, back onto the deck. */
  function undo() {
    const last = [...order.current].reverse().map((id) => deck.find((c) => c.id === id)).find((c) => c && markOf(c));
    const prev = last ?? deck.filter((c) => markOf(c)).at(-1);
    if (prev) move(prev, 'deck');
  }

  // ------------------------------------------------------------------ dragging the top card
  const drag = useRef<{ id: number; x0: number; y0: number; tx: number; ty: number; x: number; y: number; raf: number } | null>(null);
  function onPointerDown(e: ReactPointerEvent<HTMLElement>) {
    if (e.button !== 0 || drag.current) return;
    if ((e.target as HTMLElement).closest('button, input, textarea, a')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = e.currentTarget;
    el.style.transition = 'none';
    el.classList.add('dragging');
    const d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, tx: 0, ty: 0, x: 0, y: 0, raf: 0 };
    drag.current = d;
    const k = still() ? 1 : FOLLOW;
    const step = () => {
      d.x += (d.tx - d.x) * k;
      d.y += (d.ty - d.y) * k;
      el.style.translate = `${d.x}px ${d.y}px`;
      el.style.rotate = `${d.x / 22}deg`;
      const t = threshold();
      aimAt(Math.abs(d.x) < 12 ? null : { zone: d.x > 0 ? 'fine' : 'flag', armed: Math.abs(d.x) >= t });
      d.raf = requestAnimationFrame(step);
    };
    step();
  }
  function onPointerMove(e: ReactPointerEvent) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    d.tx = e.clientX - d.x0;
    d.ty = (e.clientY - d.y0) * LIFT;
  }
  function onPointerUp(e: ReactPointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    cancelAnimationFrame(d.raf);
    drag.current = null;
    const el = e.currentTarget;
    el.classList.remove('dragging');
    // Where the card is (it trails the pointer) decides, or where it was let go, if that is further.
    const x = Math.abs(d.tx) > Math.abs(d.x) ? d.tx : d.x;
    if (Math.abs(x) >= threshold()) {
      el.style.translate = '';
      el.style.rotate = '';
      el.style.transition = '';
      send(x > 0 ? 'fine' : 'flag', { x: d.x, y: d.y });
      return;
    }
    // Not far enough: it settles back on the deck.
    aimAt(null);
    el.style.transition = '';
    el.style.translate = '';
    el.style.rotate = '';
  }

  // ------------------------------------------------------------------ dragging a card out of a column
  const carry = useRef<{ card: Card; id: number; x0: number; y0: number; on: boolean } | null>(null);
  const moved = useRef(false);
  const [ghost, setGhost] = useState<{ card: Card; x: number; y: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  function zoneAt(x: number, y: number): Zone | null {
    for (const el of root.current?.querySelectorAll<HTMLElement>('[data-zone]') ?? []) {
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return el.dataset.zone as Zone;
    }
    return null;
  }
  function onItemDown(e: ReactPointerEvent<HTMLElement>, card: Card) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.tri-item-acts')) return;
    // The pointer is held only once it moves (onItemMove): a plain click still reaches the row and opens it.
    carry.current = { card, id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false };
    moved.current = false;
  }
  function onItemMove(e: ReactPointerEvent<HTMLElement>) {
    const c = carry.current;
    if (!c || e.pointerId !== c.id) return;
    pointer.current = { x: e.clientX, y: e.clientY };
    if (!c.on && Math.hypot(e.clientX - c.x0, e.clientY - c.y0) > 5) {
      c.on = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      moved.current = true;
      setGhost({ card: c.card, x: c.x0, y: c.y0 });
    }
    if (c.on) {
      const z = zoneAt(e.clientX, e.clientY);
      aimAt(z && z !== markOf(c.card)?.mark ? { zone: z, armed: true } : null);
    }
  }
  function onItemUp(e: ReactPointerEvent) {
    const c = carry.current;
    if (!c || e.pointerId !== c.id) return;
    carry.current = null;
    if (!c.on) return;
    const z = zoneAt(e.clientX, e.clientY);
    setGhost(null);
    aimAt(null);
    if (z) move(c.card, z);
  }

  // Keys: → passes, ← flags, Z (or Backspace) takes the last one back, Space shows the clauses around it.
  const keys = useRef({ fine: () => {}, flag: () => {}, undo: () => {}, context: () => {} });
  keys.current = { fine: () => send('fine'), flag: () => send('flag'), undo, context: () => setContext((c) => !c) };
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target;
      const typing = t instanceof HTMLElement && (t.closest('input, textarea, select, [role="radiogroup"], [role="listbox"], [role="menu"]') || t.isContentEditable);
      if (typing) return;
      if (e.key === 'ArrowRight') keys.current.fine();
      else if (e.key === 'ArrowLeft') keys.current.flag();
      else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') keys.current.undo();
      else if (e.key === ' ') keys.current.context();
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // The Desk's lens switch: where the reader is (the change on the top card), and leaving.
  const [leaving, leave] = useLeave();
  const anchor = (): Anchor | null => {
    const block = top?.blocks[0] ?? flagged[0]?.blocks[0];
    const b = block === undefined ? undefined : run.redline.blocks[block];
    if (!b || b.kind === 'delete') return null;
    return { index: b.revisedIndex, text: textAfter(b), offset: 160 };
  };
  useEffect(() => {
    lens.current = { anchor, leave: (then) => { const a = anchor(); leave(() => then(a)); } };
    return () => {
      lens.current = null;
    };
  });

  const vars = useMemo(() => docVars(revised.layout), [revised.layout]);
  const seen = useMemo(() => new Set(run.seen), [run.seen]);
  const zoneClass = (z: Zone) => (aim?.zone === z ? (aim.armed ? ' aim armed' : ' aim') : '');
  const dragFrom = ghost ? markOf(ghost.card)?.mark : undefined;

  /** A card's face: the change, then the note and the two ways to sort it. Live only on the top card. */
  const face = (c: Card, live: boolean, noteText: string) => (
    <>
      {c.type === 'change' ? (
        <ChangeCard item={c.item} blocks={run.redline.blocks} context={live && context} onContext={() => setContext((x) => !x)} />
      ) : (
        <QuietCard summaries={c.summaries} />
      )}
      <footer className="tri-card-foot">
        <input
          className="tri-note-field"
          value={noteText}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              send('flag');
            }
          }}
          placeholder="Note for the proper read (optional)"
          aria-label="Note to keep with a flag"
        />
        <div className="tri-actions">
          <button className="btn tri-btn flag" onClick={() => send('flag')}>
            <ArrowLeft size={15} strokeWidth={1.7} aria-hidden="true" />
            <Flag size={14} strokeWidth={1.9} aria-hidden="true" />
            Flag
          </button>
          <button className="btn tri-btn fine" onClick={() => send('fine')}>
            <Check size={15} strokeWidth={1.9} aria-hidden="true" />
            {c.type === 'quiet' ? 'All fine' : 'Fine'}
            <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
      </footer>
    </>
  );

  const columnOf = (m: Mark, cards: Card[]) => (
    <section className={`tri-col ${m}${zoneClass(m)}${dragFrom === m ? ' source' : ''}`} data-zone={m} aria-label={m === 'flag' ? 'Flagged' : 'Fine'}>
      <div className="tri-zone">
        <span className="tri-zone-icon" aria-hidden="true">
          {m === 'flag' ? <Flag size={18} strokeWidth={1.9} /> : <Check size={20} strokeWidth={2} />}
        </span>
        <span className="tri-zone-label">{m === 'flag' ? 'Flagged' : 'Fine'}</span>
        <span className="tri-zone-count">{formatCount(cards.length)}</span>
        <span className="tri-zone-drop" aria-hidden="true">
          {m === 'flag' ? <Flag size={22} strokeWidth={2} /> : <Check size={24} strokeWidth={2.2} />}
          {m === 'flag' ? 'Flag it' : 'Pass as fine'}
        </span>
      </div>
      {cards.length === 0 ? (
        <p className="tri-col-empty">{m === 'flag' ? 'Drag a card here, or press ←, to read it properly later.' : 'Drag a card here, or press →, when it reads fine.'}</p>
      ) : (
        <ol className="changes-list side-list tri-list">
          {cards.map((c) => (
            <li key={c.id} className={[ghost?.card.id === c.id && 'carried', landing.current.has(c.id) && 'landing'].filter(Boolean).join(' ') || undefined}>
              <div
                className="tri-row"
                title="Open in Compare · drag to move"
                onPointerDown={(e) => onItemDown(e, c)}
                onPointerMove={onItemMove}
                onPointerUp={onItemUp}
                onPointerCancel={() => {
                  carry.current = null;
                  setGhost(null);
                  aimAt(null);
                }}
              >
                <CardRow card={c} seen={seen} onOpen={() => !moved.current && onOpen(c.blocks[0]!)} />
                {m === 'flag' && markOf(c)?.note && <p className="tri-row-note">{markOf(c)!.note}</p>}
                <span className="tri-item-acts">
                  <button className="icon-btn" onClick={() => move(c, 'deck')} aria-label={`Put ${cardTitle(c)} back on the deck`} title="Back on the deck">
                    <Undo2 size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                  <button className="icon-btn" onClick={() => move(c, m === 'flag' ? 'fine' : 'flag')} aria-label={m === 'flag' ? `Pass ${cardTitle(c)} as fine` : `Flag ${cardTitle(c)}`} title={m === 'flag' ? 'Move to Fine' : 'Move to Flagged'}>
                    {m === 'flag' ? <Check size={14} strokeWidth={2} aria-hidden="true" /> : <Flag size={13} strokeWidth={1.9} aria-hidden="true" />}
                  </button>
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );

  return (
    <div className={['review triage', leaving && 'leaving', ghost && 'carrying'].filter(Boolean).join(' ')}>
      <div className="tri-layout" ref={root}>
        <header className="tri-head">
          <h1 className="tri-title">{revised.name}</h1>
          <p className="tri-sub">
            Compared with Draft {formatCount(numbers.original)} · {plural(deck.length, 'card')} to sort
          </p>
        </header>

        {columnOf('flag', flagged)}

        <section className={`tri-center${zoneClass('deck')}`} data-zone="deck" aria-label="Changes to sort" aria-live="polite">
          <div className="tri-deck-area">
            {deck.length === 0 ? (
              <div className="tri-done">
                <h2>Nothing to Sort</h2>
                <p className="dim">The two drafts have the same text.</p>
              </div>
            ) : (
              <>
                {done && (
                <div className="tri-done" key="done">
                  <span className="tri-done-mark" aria-hidden="true">
                    <Check size={26} strokeWidth={1.8} />
                  </span>
                  <h2>All {formatCount(deck.length)} Sorted</h2>
                  <p className="dim">
                    {flagged.length === 0
                      ? 'Nothing flagged. Every change was passed as fine.'
                      : `${plural(flagged.length, 'change')} flagged to read properly, ${formatCount(fine.length)} passed as fine.`}
                  </p>
                  {flagged.length > 0 && (
                    <div className="tri-done-actions">
                      <button className="btn primary" onClick={() => onOpen(flagged.at(-1)!.blocks[0]!)}>
                        Read the flagged changes
                        <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
                )}
                {(!done || flying.length > 0) && (
                  <div className="tri-deck" ref={deckRef} style={vars}>
                    {deck
                      .slice(done ? 0 : at, done ? 0 : at + UNDER + 1)
                      .reverse()
                      .map((c) => {
                        const depth = deck.indexOf(c) - at;
                        const isTop = depth === 0;
                        const returning = isTop && back?.id === c.id ? back : null;
                        const style: CSSProperties & Record<string, string | number> = { '--depth': depth };
                        if (returning) Object.assign(style, { '--from-x': `${returning.from.x}px`, '--from-y': `${returning.from.y}px` });
                        return (
                          <article
                            key={c.id}
                            className={['tri-card', isTop && 'top', returning && 'back'].filter(Boolean).join(' ')}
                            style={style}
                            aria-hidden={!isTop || undefined}
                            inert={!isTop}
                            onAnimationEnd={(e) => e.target === e.currentTarget && returning && setBack(null)}
                            onPointerDown={isTop ? onPointerDown : undefined}
                            onPointerMove={isTop ? onPointerMove : undefined}
                            onPointerUp={isTop ? onPointerUp : undefined}
                            onPointerCancel={isTop ? onPointerUp : undefined}
                          >
                            {face(c, isTop, isTop ? note : '')}
                          </article>
                        );
                      })}
                    {/* Copies of the cards just sent, on their way to a column, over the next card. */}
                    {flying.map((f) => (
                      <article
                        key={`f${f.key}`}
                        className="tri-card out"
                        style={
                          {
                            '--depth': 0,
                            '--from-x': `${f.from.x}px`,
                            '--from-y': `${f.from.y}px`,
                            '--from-r': `${f.from.x / 22}deg`,
                            '--to-x': `${f.to.x}px`,
                            '--to-y': `${f.to.y}px`,
                            '--to-r': `${f.to.x > 0 ? 8 : -8}deg`,
                          } as CSSProperties
                        }
                        aria-hidden="true"
                        inert
                      >
                        {face(f.card, false, f.note)}
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}
            {/* Where the columns are under the deck (a phone), each side says what it is as a card nears it. */}
            <span className={`tri-edge flag${zoneClass('flag')}`} aria-hidden="true">
              <Flag size={20} strokeWidth={1.9} />
              Flag
            </span>
            <span className={`tri-edge fine${zoneClass('fine')}`} aria-hidden="true">
              <Check size={22} strokeWidth={2} />
              Fine
            </span>
            <span className="tri-deck-drop" aria-hidden="true">
              <Undo2 size={18} strokeWidth={1.8} />
              Back on the deck
            </span>
          </div>

          <div className="tri-progress">
            <div className="tri-progress-line">
              <span className="tri-progress-pos">
                {done ? (
                  <>All {formatCount(deck.length)} sorted</>
                ) : (
                  <>
                    <b>{formatCount(at + 1)}</b> of {formatCount(deck.length)}
                  </>
                )}
              </span>
              <button className="btn ghost small" onClick={undo} disabled={sorted === 0} title="Take the last one back (Z)">
                <Undo2 size={15} strokeWidth={1.7} aria-hidden="true" />
                Undo
              </button>
            </div>
            <div className={done ? 'meter ok' : 'meter'} aria-hidden="true">
              <div style={{ width: `${deck.length ? (sorted / deck.length) * 100 : 100}%` }} />
            </div>
            <p className="tri-help">
              <kbd>←</kbd> flag · <kbd>→</kbd> fine · <kbd>Space</kbd> context · <kbd>Z</kbd> undo
            </p>
            <p className="tri-help dim">Sorting isn’t reviewing: changes passed here stay unticked in Compare.</p>
          </div>
        </section>

        {columnOf('fine', fine)}
      </div>
      {ghost && <Ghost row={<CardRow card={ghost.card} seen={seen} onOpen={() => {}} />} start={ghost} pointer={pointer} />}
    </div>
  );
}

/** A card carried out of a column: it trails the pointer, as the dragged card does. */
function Ghost({ row, start, pointer }: { row: ReactNode; start: { x: number; y: number }; pointer: { current: { x: number; y: number } } }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const at = { ...start };
    const k = still() ? 1 : FOLLOW;
    let raf = 0;
    const step = () => {
      const t = pointer.current;
      at.x += (t.x - at.x) * k;
      at.y += (t.y - at.y) * k;
      el.style.left = `${at.x - el.offsetWidth / 2}px`;
      // Under the pointer, so the column it is carried to still shows its name.
      el.style.top = `${at.y + 18}px`;
      raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <ol className="changes-list side-list tri-ghost" ref={ref} aria-hidden="true" inert>
      <li>{row}</li>
    </ol>,
    document.body,
  );
}

/** One change: where, its kind, what it touches, and the paragraph marked up; the clauses either side on request. */
function ChangeCard({ item, blocks, context, onContext }: { item: TriageItem; blocks: Block[]; context: boolean; onContext: () => void }) {
  const s = item.summary;
  const block = blocks[s.block]!;
  const near = (step: number) => {
    for (let i = s.block + step; i >= 0 && i < blocks.length; i += step) {
      const b = blocks[i]!;
      if (b.kind !== 'delete') return b;
    }
    return null;
  };
  const before = context ? near(-1) : null;
  const after = context ? near(1) : null;
  return (
    <>
      <header className="tri-card-head">
        <span className="change-kind" style={{ '--c': s.moved ? 'var(--t-purple-dot)' : KIND_COLOR[s.kind] } as CSSProperties} aria-hidden="true" />
        <h3 className="tri-card-title">{s.clause ?? `Paragraph ${formatCount(s.paragraph)}`}</h3>
        <span className="mini-tag">{s.moved ? (s.kind === 'insert' ? 'Moved here' : 'Moved away') : KIND_LABEL[s.kind]}</span>
      </header>
      {item.signals.length > 0 && (
        <ul className="tri-signals" aria-label="What it touches">
          {item.signals.map((g, i) => (
            <li key={i} className={`tri-signal ${g.kind}${g.kind === 'definition' && g.change === 'removed' ? ' warn' : ''}`}>
              {signalText(g)}
            </li>
          ))}
        </ul>
      )}
      <div className="tri-text">
        {before && (
          <p className="tri-near">
            <SideText block={before} side="revised" />
          </p>
        )}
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
        {after && (
          <p className="tri-near">
            <SideText block={after} side="revised" />
          </p>
        )}
      </div>
      <button className="text-btn tri-context" onClick={onContext} aria-expanded={context}>
        <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
        {context ? 'Hide the clauses around it' : 'Show the clauses around it'}
      </button>
    </>
  );
}

/** Every edit that changed no words, on one card, to pass together. */
function QuietCard({ summaries }: { summaries: ChangeSummary[] }) {
  return (
    <>
      <header className="tri-card-head">
        <span className="change-kind" style={{ '--c': 'var(--t-gray-dot)' } as CSSProperties} aria-hidden="true" />
        <h3 className="tri-card-title">{plural(summaries.length, 'Edit That Changes', 'Edits That Change')} No Words</h3>
      </header>
      <p className="tri-quiet-lead dim">Spacing, quotes, capitals, clause numbers or formatting only. Pass them together, or flag them to look through in Compare.</p>
      <ul className="tri-quiet">
        {summaries.slice(0, 8).map((s) => (
          <li key={s.block}>
            <span className="tri-quiet-where">{s.clause ?? `Paragraph ${formatCount(s.paragraph)}`}</span>
            {s.noise && <span className="mini-tag">{NOISE_LABEL[s.noise]}</span>}
          </li>
        ))}
        {summaries.length > 8 && <li className="dim">and {formatCount(summaries.length - 8)} more</li>}
      </ul>
    </>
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

const cardTitle = (c: Card) => (c.type === 'change' ? (c.item.summary.clause ?? `Paragraph ${formatCount(c.item.summary.paragraph)}`) : `${plural(c.summaries.length, 'edit that changes', 'edits that change')} no words`);

/** A card as a row of Compare's list of changes: the same row, with the edits that change no words as one. */
function CardRow({ card, seen, onOpen }: { card: Card; seen: Set<number>; onOpen: () => void }) {
  if (card.type === 'change') {
    const s = card.item.summary;
    return <ChangeRow s={s} current={false} seen={seen.has(s.block)} onOpen={onOpen} />;
  }
  const first = card.summaries[0]!;
  const s: ChangeSummary = { kind: 'modify', block: first.block, paragraph: first.paragraph, clause: cardTitle(card), removed: '', added: '' };
  return <ChangeRow s={s} current={false} seen={card.blocks.every((b) => seen.has(b))} line="Spacing, quotes, capitals, numbers or formatting" onOpen={onOpen} />;
}

function textAfter(b: Block): string {
  if (b.kind === 'modify') return b.segments.filter((g) => g.kind !== 'delete').map((g) => g.text).join('');
  return b.text;
}

function cssMs(token: string, fallback: number): number {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token));
  return Number.isFinite(v) ? v : fallback;
}
