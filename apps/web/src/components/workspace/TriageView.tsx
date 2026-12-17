// The Triage lens: a round's changes as a deck of cards, one at a time, to sort before reading them properly. Each card
// is one change, marked up as on the page, with what makes it matter (a defined term it touches, money, time, risk, an
// obligation loosened). Swipe right (or →) to pass it as fine, left (or ←) to flag it for a proper read, with a note.
// The weightiest come first; edits that change no words come last, together, to pass in one go.
//
// Sorting is not reviewing: a change passed here stays unticked in Compare. What is flagged is listed beside the deck
// and opens in Compare, where it is read in full.
import { triageChanges, type Block, type ChangeSummary, type Signal, type TriageItem } from '@redline/diff-core';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Flag, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { Run, TriageMark } from '../../model.ts';
import { KIND_COLOR, KIND_LABEL, NOISE_LABEL } from '../Changes.tsx';
import { docVars } from '../Pages.tsx';
import { BlockText, SideText } from '../RedlineView.tsx';
import { PanelHead, useLeave, type Anchor, type LensRef } from '../SidePanel.tsx';
import { formatCount, plural } from '../ui.tsx';
import type { ProjectDraft } from '../../model.ts';

type Mark = TriageMark['mark'];

/** A card of the deck: one change, or every edit that changed no words. */
type Card = { id: string; blocks: number[] } & ({ type: 'change'; item: TriageItem } | { type: 'quiet'; summaries: ChangeSummary[] });

/** How far a card is dragged before letting go sends it (px), or how fast (px/ms). */
const SEND_AT = 120;
const SEND_SPEED = 0.6;
/** Cards drawn under the top one. */
const UNDER = 2;

export function TriageView({
  run,
  revised,
  numbers,
  lens,
  onMark,
  onOpen,
}: {
  run: Run;
  /** The later draft, for its page layout (the card is set in its font). */
  revised: ProjectDraft;
  numbers: { original: number; revised: number };
  lens: LensRef;
  /** Marks changes (null clears them), with a note for a flag. */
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
  const sorted = done ? deck.length : deck.filter((c) => markOf(c)).length;
  const flagged = deck.filter((c) => markOf(c)?.mark === 'flag');
  const passed = deck.filter((c) => markOf(c)?.mark === 'fine').length;
  const top = done ? null : deck[at]!;

  // The top card: dragged (dx), on its way out (sent), or coming back from an undo (back).
  const [drag, setDrag] = useState<{ x0: number; y0: number; dx: number; dy: number; t0: number; id: number } | null>(null);
  const [sent, setSent] = useState<{ id: string; dir: 'left' | 'right'; from: number } | null>(null);
  const [back, setBack] = useState<{ id: string; dir: 'left' | 'right' } | null>(null);
  const [note, setNote] = useState('');
  const [context, setContext] = useState(false);
  useEffect(() => {
    setNote('');
    setContext(false);
  }, [top?.id]);
  const lastDir = useRef(new Map<string, 'left' | 'right'>());

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function send(mark: Mark, from = 0) {
    if (!top || sent) return;
    const dir = mark === 'fine' ? 'right' : 'left';
    lastDir.current.set(top.id, dir);
    const commit = () => {
      setSent(null);
      onMark(top.blocks, mark, mark === 'flag' && note.trim() ? note.trim() : undefined);
    };
    if (still()) return commit();
    setSent({ id: top.id, dir, from });
    window.setTimeout(commit, cssMs('--t-move', 380));
  }
  function undo() {
    if (sent) return;
    const prev = deck[(done ? deck.length : at) - 1];
    if (!prev || !markOf(prev)) return;
    setBack({ id: prev.id, dir: lastDir.current.get(prev.id) ?? (markOf(prev)!.mark === 'fine' ? 'right' : 'left') });
    onMark(prev.blocks, null);
  }

  function onPointerDown(e: ReactPointerEvent) {
    if (sent || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input, textarea, a')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, t0: performance.now(), id: e.pointerId });
  }
  function onPointerMove(e: ReactPointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    setDrag({ ...drag, dx: e.clientX - drag.x0, dy: (e.clientY - drag.y0) * 0.3 });
  }
  function onPointerUp(e: ReactPointerEvent) {
    if (!drag || e.pointerId !== drag.id) return;
    const speed = Math.abs(drag.dx) / Math.max(1, performance.now() - drag.t0);
    const go = Math.abs(drag.dx) > SEND_AT || (speed > SEND_SPEED && Math.abs(drag.dx) > 30);
    setDrag(null);
    if (go) send(drag.dx > 0 ? 'fine' : 'flag', drag.dx);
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
  const dx = drag?.dx ?? 0;
  const lean = Math.max(-1, Math.min(1, dx / SEND_AT));

  return (
    <div className={['review triage', leaving && 'leaving'].filter(Boolean).join(' ')}>
      <div className="review-body">
        <aside className="changes-panel side-panel" aria-label="Triage">
          <PanelHead title={<h1 className="side-title">{revised.name}</h1>} sub={<>Compared with Draft {formatCount(numbers.original)}</>} mode="review" />

          <section className="side-section tri-tally" aria-label="Sorted so far">
            <div className="tri-tally-line">
              <span>
                <b>{formatCount(sorted)}</b> of {formatCount(deck.length)} sorted
              </span>
              <button className="btn ghost small" onClick={undo} disabled={sorted === 0 || !!sent} title="Take the last one back (Z)">
                <Undo2 size={15} strokeWidth={1.7} aria-hidden="true" />
                Undo
              </button>
            </div>
            <div className={done ? 'meter ok' : 'meter'} aria-hidden="true">
              <div style={{ width: `${deck.length ? (sorted / deck.length) * 100 : 100}%` }} />
            </div>
            <p className="tri-tally-counts">
              <span className="tri-count fine">
                <Check size={13} strokeWidth={2} aria-hidden="true" />
                {formatCount(passed)} fine
              </span>
              <span className="tri-count flag">
                <Flag size={12} strokeWidth={2} aria-hidden="true" />
                {formatCount(flagged.length)} flagged
              </span>
            </p>
          </section>

          <h2 className="side-label side-label-list">
            Flagged <span className="side-count">{formatCount(flagged.length)}</span>
          </h2>
          {flagged.length === 0 ? (
            <p className="tri-empty dim">Changes you flag gather here, to read properly in Compare.</p>
          ) : (
            <ol className="changes-list side-list tri-flagged">
              {flagged.map((c) => (
                <li key={c.id}>
                  <button className="change-row" onClick={() => onOpen(c.blocks[0]!)}>
                    <Flag className="tri-flag-icon" size={13} strokeWidth={2} aria-hidden="true" />
                    <span className="change-main">
                      <span className="change-where">
                        <span className="change-where-text">{cardTitle(c)}</span>
                      </span>
                      {markOf(c)?.note ? <span className="change-line tri-note">{markOf(c)!.note}</span> : <span className="change-line">{cardLine(c)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}

          <div className="changes-foot side-foot">
            <p className="tri-help">
              <kbd>←</kbd> flag · <kbd>→</kbd> fine · <kbd>Space</kbd> context · <kbd>Z</kbd> undo
            </p>
            <p className="tri-help dim">Sorting isn’t reviewing: changes passed here stay unticked in Compare.</p>
          </div>
        </aside>

        <section className="review-docs tri-stage" aria-label="Changes to sort" aria-live="polite">
          {deck.length === 0 ? (
            <div className="tri-done">
              <h2>Nothing to Sort</h2>
              <p className="dim">The two drafts have the same text.</p>
            </div>
          ) : done ? (
            <div className="tri-done" key="done">
              <span className="tri-done-mark" aria-hidden="true">
                <Check size={26} strokeWidth={1.8} />
              </span>
              <h2>All {formatCount(deck.length)} Sorted</h2>
              <p className="dim">
                {flagged.length === 0
                  ? 'Nothing flagged. Every change was passed as fine.'
                  : `${plural(flagged.length, 'change')} flagged to read properly, ${formatCount(passed)} passed as fine.`}
              </p>
              <div className="tri-done-actions">
                <button className="btn" onClick={undo}>
                  <Undo2 size={15} strokeWidth={1.7} aria-hidden="true" />
                  Undo last
                </button>
                {flagged.length > 0 && (
                  <button className="btn primary" onClick={() => onOpen(flagged[0]!.blocks[0]!)}>
                    Read the flagged changes
                    <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="tri-deck" style={vars}>
              {deck
                .slice(at, at + UNDER + 1)
                .reverse()
                .map((c) => {
                  const depth = deck.indexOf(c) - at;
                  const isTop = depth === 0;
                  const out = sent?.id === c.id ? sent : null;
                  const returning = isTop && back?.id === c.id ? back : null;
                  const style: CSSProperties & Record<string, string | number> = { '--depth': depth };
                  if (isTop && drag) {
                    style.translate = `${dx}px ${drag.dy}px`;
                    style.rotate = `${dx / 18}deg`;
                    style.transition = 'none';
                  }
                  if (out) {
                    style['--from'] = `${out.from}px`;
                    style['--from-r'] = `${out.from / 18}deg`;
                  }
                  return (
                    <article
                      key={c.id}
                      className={['tri-card', isTop && 'top', out && `out ${out.dir}`, returning && `back ${returning.dir}`].filter(Boolean).join(' ')}
                      style={style}
                      aria-hidden={!isTop || undefined}
                      inert={!isTop}
                      onAnimationEnd={() => returning && setBack(null)}
                      onPointerDown={isTop ? onPointerDown : undefined}
                      onPointerMove={isTop ? onPointerMove : undefined}
                      onPointerUp={isTop ? onPointerUp : undefined}
                      onPointerCancel={() => setDrag(null)}
                    >
                      {isTop && (
                        <>
                          <span className="tri-stamp fine" style={{ opacity: Math.max(0, lean) }} aria-hidden="true">
                            Fine
                          </span>
                          <span className="tri-stamp flag" style={{ opacity: Math.max(0, -lean) }} aria-hidden="true">
                            Flag
                          </span>
                        </>
                      )}
                      {c.type === 'change' ? (
                        <ChangeCard item={c.item} blocks={run.redline.blocks} context={isTop && context} onContext={() => setContext((x) => !x)} />
                      ) : (
                        <QuietCard summaries={c.summaries} />
                      )}
                      {isTop && (
                        <footer className="tri-card-foot">
                          <input
                            className="tri-note-field"
                            value={note}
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
                            <span className="tri-pos">
                              {formatCount(at + 1)} of {formatCount(deck.length)}
                            </span>
                            <button className="btn tri-btn fine" onClick={() => send('fine')}>
                              <Check size={15} strokeWidth={1.9} aria-hidden="true" />
                              {c.type === 'quiet' ? 'All fine' : 'Fine'}
                              <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
                            </button>
                          </div>
                        </footer>
                      )}
                    </article>
                  );
                })}
            </div>
          )}
        </section>
      </div>
    </div>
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
const cardLine = (c: Card) => {
  if (c.type === 'quiet') return 'Spacing, quotes, capitals, numbers or formatting';
  const s = c.item.summary;
  return [s.removed && `−${s.removed}`, s.added && `+${s.added}`].filter(Boolean).join('  ');
};

function textAfter(b: Block): string {
  if (b.kind === 'modify') return b.segments.filter((g) => g.kind !== 'delete').map((g) => g.text).join('');
  return b.text;
}

function cssMs(token: string, fallback: number): number {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token));
  return Number.isFinite(v) ? v : fallback;
}
