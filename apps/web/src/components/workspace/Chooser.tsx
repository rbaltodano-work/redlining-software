// The chooser, in front of the Desk (a trial: App.tsx SHOW_CHOOSER). A draft that arrives, or is picked on the Table,
// opens here rather than straight into Compare: the draft's first page on the right, and on the left what it is, what
// changed since the draft before, and the four ways in (Read, Triage, Compare, Write), one of them suggested from how
// far its reading has got. The same four are the lens switch in the bar, which picks one too; once on the Desk, the
// lens switch is how to change.
//
// The project's drafts sit side by side, one to a screen, and slide sideways on a spring (spring.ts). Big arrows either
// side step to the draft before or after (pointed at, each names it, and the drafts lean 24px away to make room), and
// dots along the foot, one per draft, go straight to one (pointed at, a card trailing the pointer names it). ← and →
// step between drafts, as Shift and the wheel or a sideways swipe on a trackpad do; ↑ and ↓ between the ways in. On a touch screen a swipe sideways carries the drafts with the
// finger to the one before or after (on a phone it is the only way: the arrows go, phone.css).
import { ArrowLeft, ArrowRight, BookOpen, GalleryVerticalEnd, GitCompareArrows, PenLine } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type WheelEvent } from 'react';
import { createPortal } from 'react-dom';
import { changeCount, formatDay, formatSaved, type DraftInProgress, type ProjectDraft, type Run } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import { EditableName, typeOver } from '../ProjectHeader.tsx';
import type { Lens } from '../SidePanel.tsx';
import { useTipPresence } from '../tipPresence.ts';
import { formatCount, plural } from '../ui.tsx';
import { DraftActions, type DraftActs } from './DraftActions.tsx';
import type { Round } from './rounds.ts';
import { motionBlur } from './motionBlur.ts';
import { spring, type Spring } from './spring.ts';
import { followThumbs } from './thumbBlur.ts';
import { useFlown } from './zoom.ts';

/** The way in suggested for a draft: from whether it has changes, and how far they have been sorted and read. */
export function suggestLens(round: Round | null, run: Run | null): Lens {
  if (!round) return 'read';
  const total = changeCount(round.redline);
  if (total === 0) return 'read';
  const sorted = run?.triage?.length ?? 0;
  const read = run?.seen.length ?? 0;
  if (sorted === 0 && read === 0 && total >= 6) return 'triage';
  if (read < total) return 'compare';
  return 'write';
}

/** One draft of the project, as the chooser shows it. */
export interface ChooserDraft {
  draft: ProjectDraft;
  /** This draft against the one before it; none for the first. */
  round: Round | null;
  /** The comparison of that round, once opened: how far it was sorted and read. */
  run: Run | null;
  previousName: string | null;
  /** The next draft, already being written from this one. */
  writing: DraftInProgress | null;
}

/** What a draft is called here: what the reviewer typed over it, or its number. */
const labelOf = (d: ChooserDraft, number: number) => d.draft.label ?? `Draft ${formatCount(number)}`;

/** How far the drafts lean away from an arrow pointed at, to make room for its name. */
const LEAN = 24;
/** Scrolled sideways: how far on a trackpad goes to the next draft... */
const WHEEL_STEP = 60;
/** ...how much more of the screen's width takes each one after it, in the same scroll... */
const WHEEL_MORE = 0.4;
/** ...and the pause (ms) that ends a scroll. */
const WHEEL_PAUSE = 150;

export function Chooser({
  drafts,
  index,
  onPick,
  onChoose,
  onLabel,
  acts,
}: {
  /** Every draft of the project, oldest first. */
  drafts: ChooserDraft[];
  /** The one in front. */
  index: number;
  /** Bring another draft to the front. */
  onPick: (index: number) => void;
  onChoose: (lens: Lens) => void;
  /** Call a draft something else; undefined, its number again. */
  onLabel: (draftId: number, label: string | undefined) => void;
  /** The "…" on the draft's page. */
  acts: DraftActs;
}) {
  const flown = useFlown();
  const total = drafts.length;
  const [hover, setHover] = useState<'prev' | 'next' | null>(null);
  // An arrow that goes (at the first or last draft) takes its hover with it.
  const leaning = hover === 'prev' && index > 0 ? LEAN : hover === 'next' && index < total - 1 ? -LEAN : 0;

  // The drafts ride on one spring, text and page together: a screen's width per draft, and the lean.
  const main = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const ride = useRef<Spring | null>(null);
  const width = useRef(0);
  const target = useRef({ index, leaning, total });
  target.current = { index, leaning, total };
  useLayoutEffect(() => {
    const el = main.current!;
    // A draft's width is the track's (each slide is all of it), not the chooser's: the scroller keeps room for its
    // scroll bar where it has one, and stepping by the chooser's width left each draft that much further off centre.
    const slideWidth = () => track.current?.clientWidth || el.clientWidth;
    width.current = slideWidth();
    // Fast, they smear sideways (motionBlur.ts): only the drafts on screen, each a screen wide, so a long jump across
    // the dots doesn't filter every one. That is their text; their pages smear as every thumbnail does (thumbBlur.ts).
    const blur = motionBlur();
    const s = spring(-index * width.current, (x, v) => {
      const t = track.current;
      if (!t) return;
      t.style.translate = `${x}px 0`;
      blur.frame();
      if (v) followThumbs(t, 80);
      const w = width.current;
      for (let i = 0; i < t.children.length; i++) {
        const left = i * w + x;
        const text = t.children[i]!.querySelector('.choose-main');
        if (text) blur.set(text, left < w && left + w > 0 ? v : 0);
      }
    });
    ride.current = s;
    // A window resized moves the drafts with it, at once.
    const ro = new ResizeObserver(() => {
      if (slideWidth() === width.current) return;
      width.current = slideWidth();
      s.to(-target.current.index * width.current + target.current.leaning, true);
    });
    ro.observe(el);
    if (track.current) ro.observe(track.current);
    return () => {
      ro.disconnect();
      s.stop();
      blur.dispose();
    };
    // Made once; where it heads is set below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => ride.current?.to(-index * width.current + leaning), [index, leaning]);

  // One way in is highlighted at a time, and it is the one with the focus, so Enter opens it (owner, 2026-12-18): the
  // top one that is open to start with, then wherever ↑, ↓ or the pointer takes it. It looks hovered, with no ring.
  useEffect(() => {
    track.current?.children[index]?.querySelector<HTMLButtonElement>('.choose-option:not(:disabled)')?.focus({ preventScroll: true });
  }, [index]);
  useEffect(() => {
    const el = main.current;
    if (!el) return;
    function onMove(e: PointerEvent) {
      // Not while a draft's name is being typed, or its page's menu is open.
      const on = document.activeElement;
      if (on instanceof HTMLElement && (on.isContentEditable || on.closest('.draft-acts'))) return;
      const option = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('.choose-option:not(:disabled)') : null;
      if (option && option !== document.activeElement) option.focus({ preventScroll: true });
    }
    el.addEventListener('pointermove', onMove);
    return () => el.removeEventListener('pointermove', onMove);
  }, []);

  const pick = useRef(onPick);
  pick.current = onPick;

  // A swipe, by finger or pen (a mouse has the arrows): once the finger has gone further sideways than up or down,
  // the drafts follow it, giving way at the first and last as if on elastic. Let go, they go on to the draft before or
  // after if carried a quarter of the screen or flung, and spring back if not. Up and down is left to the page's own
  // scrolling (touch-action: pan-y, phone.css), which takes the finger over from us if it starts.
  useEffect(() => {
    const el = main.current;
    if (!el) return;
    let from: { x: number; y: number; id: number } | null = null;
    let sideways = false;
    let lastX = 0;
    let lastT = 0;
    let speed = 0; // px per ms, smoothed
    const home = () => -target.current.index * width.current + target.current.leaning;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      from = { x: e.clientX, y: e.clientY, id: e.pointerId };
      sideways = false;
      lastX = e.clientX;
      lastT = e.timeStamp;
      speed = 0;
    };
    const move = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      if (!sideways) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) from = null;
        if (!from || Math.abs(dx) < 10) return;
        sideways = true;
      }
      const dt = e.timeStamp - lastT;
      if (dt > 0) speed = 0.7 * ((e.clientX - lastX) / dt) + 0.3 * speed;
      lastX = e.clientX;
      lastT = e.timeStamp;
      const { index: at, total: n } = target.current;
      const pastEnd = (dx > 0 && at === 0) || (dx < 0 && at === n - 1);
      ride.current?.to(home() + (pastEnd ? dx * 0.3 : dx), true);
    };
    const up = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const dx = e.clientX - from.x;
      const was = sideways;
      from = null;
      sideways = false;
      if (!was) return;
      // The lift would also be a tap on whichever way in the finger ended over: that isn't what it meant.
      const swallow = (c: Event) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 400);
      const { index: at, total: n } = target.current;
      const flung = Math.abs(speed) > 0.4 && Math.sign(speed) === Math.sign(dx);
      const far = Math.abs(dx) > width.current * 0.25;
      const to = flung || far ? Math.max(0, Math.min(n - 1, at - Math.sign(dx))) : at;
      if (to !== at) pick.current(to);
      else ride.current?.to(home());
    };
    const cancel = (e: PointerEvent) => {
      if (!from || e.pointerId !== from.id) return;
      const was = sideways;
      from = null;
      sideways = false;
      if (was) ride.current?.to(home());
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, []);
  // Scrolled sideways, as the Table's row is: Shift and the wheel, or a trackpad swiped sideways. Each notch of a wheel
  // goes one draft along. On a trackpad the drafts are drawn along with it until it has gone far enough for the next,
  // and spring back if it stops short.
  useEffect(() => {
    const el = main.current;
    if (!el) return;
    let gone = 0; // px since the last draft stepped to, + towards the later ones
    let need = WHEEL_STEP;
    let notches = false; // a mouse wheel's scroll, told by how it starts: one big whole step
    let last = -Infinity;
    let settle = 0;
    // Steps can come quicker than the screen is drawn: where the last one was sent from, and to.
    let sent = { from: -1, to: -1 };
    const home = () => -target.current.index * width.current + target.current.leaning;
    const wheel = (e: globalThis.WheelEvent) => {
      if (e.ctrlKey || e.metaKey) return;
      // With Shift, Windows browsers can still report the wheel in deltaY.
      const by = e.shiftKey ? e.deltaX || e.deltaY : Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : 0;
      if (!by) return;
      e.preventDefault();
      if (e.timeStamp - last > WHEEL_PAUSE) {
        gone = 0;
        need = WHEEL_STEP;
        sent = { from: -1, to: -1 };
        notches = e.deltaMode !== 0 || (Math.abs(by) >= 40 && Number.isInteger(by));
      }
      last = e.timeStamp;
      if (Math.sign(by) !== Math.sign(gone)) gone = 0;
      gone += by;
      const { index: shown, total: n } = target.current;
      const at = sent.from === shown ? sent.to : shown;
      const to = at + Math.sign(by);
      const end = to < 0 || to >= n;
      window.clearTimeout(settle);
      if (!end && (notches || Math.abs(gone) >= need)) {
        gone = 0;
        need = width.current * WHEEL_MORE;
        sent = { from: shown, to };
        pick.current(to);
        return;
      }
      // Drawn along, less as it goes; at the first and last only a little.
      if (at === shown) ride.current?.to(home() - Math.sign(gone) * Math.min(Math.abs(gone) * 0.5, end ? 24 : 60));
      settle = window.setTimeout(() => {
        gone = 0;
        ride.current?.to(home());
      }, WHEEL_PAUSE);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      window.clearTimeout(settle);
      el.removeEventListener('wheel', wheel);
    };
  }, []);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.closest('input, textarea, select, [role="listbox"], [role="menu"]') || t.isContentEditable)) return;
      // ↑ and ↓ move through the ways in that are open, stopping at the ends.
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const options = [...(track.current?.children[index]?.querySelectorAll<HTMLButtonElement>('.choose-option:not(:disabled)') ?? [])];
        if (!options.length) return;
        e.preventDefault();
        const at = options.indexOf(document.activeElement as HTMLButtonElement);
        const next = at < 0 ? (e.key === 'ArrowDown' ? 0 : options.length - 1) : Math.max(0, Math.min(options.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
        options[next]!.focus({ preventScroll: true });
        return;
      }
      const to = e.key === 'ArrowLeft' ? index - 1 : e.key === 'ArrowRight' ? index + 1 : -1;
      if (to < 0 || to >= total) return;
      e.preventDefault();
      pick.current(to);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, total]);

  // The dots' card: which dot is under the pointer, and where the pointer is.
  const [tipAt, setTipAt] = useState<number | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const tipShow = useTipPresence(tipAt !== null && drafts[tipAt] ? tipAt : null);
  const tipDraft = tipShow.shown === null ? undefined : drafts[tipShow.shown];

  const before = drafts[index - 1];
  const after = drafts[index + 1];
  // The arrows run the full height of either side, over the draft's margins, so the wheel over them still scrolls it.
  // Sideways, it steps between drafts instead (above).
  const onArrowWheel = (e: WheelEvent) => !e.defaultPrevented && scroller.current?.scrollBy({ top: e.deltaY });

  return (
    <main className={flown ? 'ws-choose flown' : 'ws-choose'} ref={main}>
      <div className="choose-scroll" ref={scroller}>
        <div className="choose-track" ref={track}>
          {drafts.map((d, i) => (
            <div className="choose-slide" key={d.draft.id} inert={i !== index}>
              <Slide {...d} number={i + 1} total={total} front={i === index} onChoose={onChoose} onLabel={(label) => onLabel(d.draft.id, label)} acts={acts} />
            </div>
          ))}
        </div>
      </div>

      {before && (
        <button
          className="choose-arrow prev"
          aria-label={`Draft before: ${labelOf(before, index)}, ${before.draft.name}`}
          onClick={() => onPick(index - 1)}
          onPointerEnter={() => setHover('prev')}
          onPointerLeave={() => setHover(null)}
          onWheel={onArrowWheel}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover('prev')}
          onBlur={() => setHover(null)}
        >
          <span className="choose-arrow-mark">
            <ArrowLeft size={36} strokeWidth={1.25} aria-hidden="true" />
            <ArrowName d={before} number={index} />
          </span>
        </button>
      )}
      {after && (
        <button
          className="choose-arrow next"
          aria-label={`Draft after: ${labelOf(after, index + 2)}, ${after.draft.name}`}
          onClick={() => onPick(index + 1)}
          onPointerEnter={() => setHover('next')}
          onPointerLeave={() => setHover(null)}
          onWheel={onArrowWheel}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover('next')}
          onBlur={() => setHover(null)}
        >
          <span className="choose-arrow-mark">
            <ArrowRight size={36} strokeWidth={1.25} aria-hidden="true" />
            <ArrowName d={after} number={index + 2} />
          </span>
        </button>
      )}

      {total > 1 && (
        <nav
          className="choose-dots"
          aria-label="Drafts"
          onPointerMove={(e) => (pointer.current = { x: e.clientX, y: e.clientY })}
          onPointerLeave={() => setTipAt(null)}
        >
          {drafts.map((d, i) => (
            <button
              key={d.draft.id}
              className="choose-dot"
              aria-label={`${labelOf(d, i + 1)}: ${d.draft.name}`}
              aria-current={i === index ? 'true' : undefined}
              onPointerEnter={(e) => {
                pointer.current = { x: e.clientX, y: e.clientY };
                setTipAt(i);
              }}
              onClick={() => onPick(i)}
            />
          ))}
        </nav>
      )}
      {tipDraft && <DotTip pointer={pointer} d={tipDraft} number={tipShow.shown! + 1} leaving={tipShow.leaving} />}
    </main>
  );
}

/** What an arrow says when pointed at: the draft it goes to, short enough to sit beside it clear of the draft (the dots'
 * card and the arrow's own label give the whole name). */
function ArrowName({ d, number }: { d: ChooserDraft; number: number }) {
  return (
    <span className="choose-arrow-name" aria-hidden="true">
      <span className="choose-arrow-title">{labelOf(d, number)}</span>
      <span className="choose-arrow-when">{formatDay(d.draft.date.iso)}</span>
    </span>
  );
}

/** The dots' card, trailing the pointer on a spring a little above it, kept inside the window. */
function DotTip({
  pointer,
  d,
  number,
  leaving,
}: {
  pointer: { current: { x: number; y: number } };
  d: ChooserDraft;
  number: number;
  /** Fading out (useTipPresence). */
  leaving: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const at = { ...pointer.current };
    const place = () => {
      const w = el.offsetWidth;
      el.style.left = `${Math.max(8, Math.min(at.x - w / 2, window.innerWidth - w - 8))}px`;
      el.style.top = `${Math.max(8, at.y - el.offsetHeight - 16)}px`;
    };
    const x = spring(at.x, (v) => ((at.x = v), place()));
    const y = spring(at.y, (v) => ((at.y = v), place()));
    let raf = 0;
    const follow = () => {
      x.to(pointer.current.x);
      y.to(pointer.current.y);
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      cancelAnimationFrame(raf);
      x.stop();
      y.stop();
    };
  }, [pointer]);
  return createPortal(
    <div className={leaving ? 'timeline-tip choose-dot-tip leaving' : 'timeline-tip choose-dot-tip'} ref={ref} aria-hidden="true">
      <span className="timeline-tip-date">
        {labelOf(d, number)} · {formatDay(d.draft.date.iso)}
      </span>
      <span className="choose-tip-name">{d.draft.name}</span>
    </div>,
    document.body,
  );
}

/** One draft: what it is, what changed, the four ways in, and its first page. */
function Slide({
  onLabel,
  draft,
  number,
  total,
  round,
  run,
  previousName,
  writing,
  front,
  onChoose,
  acts,
}: ChooserDraft & { number: number; total: number; front: boolean; onChoose: (lens: Lens) => void; onLabel: (label: string | undefined) => void; acts: DraftActs }) {
  const suggested = suggestLens(round, run);
  const changes = round ? changeCount(round.redline) : 0;
  const sorted = run?.triage?.length ?? 0;
  const read = Math.min(changes, run?.seen.length ?? 0);
  const stats = round?.redline.stats;

  const options: { id: Lens; label: string; icon: ReactNode; key: string; text: string; state?: string; off?: string }[] = [
    {
      id: 'triage',
      label: 'Triage',
      icon: <GalleryVerticalEnd size={20} strokeWidth={1.5} />,
      key: 'T',
      text: changes
        ? `Sort the ${plural(changes, 'change')} card by card: pass what’s fine, flag what needs a proper read. A few minutes, anywhere.`
        : 'Sort the changes card by card: pass what’s fine, flag what needs a proper read.',
      state: sorted ? `${formatCount(Math.min(sorted, changes))} of ${formatCount(changes)} sorted` : undefined,
      off: round ? (changes ? undefined : 'Nothing changed since the draft before') : 'The first draft has nothing before it to sort',
    },
    {
      id: 'read',
      label: 'Read',
      icon: <BookOpen size={20} strokeWidth={1.5} />,
      key: 'R',
      text: 'The clean draft, with its date, who sent it and its clauses as an outline.',
    },
    {
      id: 'compare',
      label: 'Compare',
      icon: <GitCompareArrows size={20} strokeWidth={1.5} />,
      key: 'C',
      text: 'Every change marked up on the page, beside the list, read one at a time.',
      state: read ? `${formatCount(read)} of ${formatCount(changes)} read` : undefined,
      off: round ? undefined : 'The first draft has nothing before it to compare with',
    },
    {
      id: 'write',
      label: 'Write',
      icon: <PenLine size={20} strokeWidth={1.5} />,
      key: 'W',
      text: writing ? `Carry on with ${writing.name}, saved ${formatSaved(writing.savedAt)}.` : 'Start the next draft by changing this one.',
    },
  ];

  const title = `choose-title-${draft.id}`;
  const numbered = `Draft ${formatCount(number)}`;
  const section = useRef<HTMLElement>(null);
  return (
    <>
      <section className="choose-main" aria-labelledby={title} ref={section}>
        <p className="choose-eyebrow">
          {formatCount(number)} of {formatCount(total)} · {formatDay(draft.date.iso)}
        </p>
        {/* The biggest thing here, so a draft can be told at a glance as they slide past. A click types over it, as on
            the project's name; emptied, it goes by its number again. */}
        <h1 className="choose-title" id={title}>
          <EditableName
            name={draft.label ?? numbered}
            label="Draft name"
            fallback={numbered}
            onRename={(v) => onLabel(v === numbered ? undefined : v)}
            onKeyLeave={() => section.current?.querySelector<HTMLButtonElement>('.choose-option:not(:disabled)')?.focus({ preventScroll: true })}
          />
        </h1>
        <p className="choose-file">{draft.name}</p>
        <p className="choose-since">
          {round && stats ? (
            changes === 0 ? (
              <>Reads the same as {previousName}.</>
            ) : (
              <>
                Since {previousName}: <span className="added">+{formatCount(stats.wordsInserted)}</span> <span className="removed">−{formatCount(stats.wordsDeleted)}</span> ·{' '}
                {plural(changes, 'change')}
              </>
            )
          ) : (
            <>The first draft of this project.</>
          )}
        </p>

        <h2 className="side-label choose-label">Open With</h2>
        <ul className="choose-list">
          {options.map((o, i) => (
            <li key={o.id} style={{ '--i': i } as CSSProperties}>
              <button
                className={o.id === suggested ? 'choose-option suggested' : 'choose-option'}
                disabled={!!o.off}
                title={o.off}
                onClick={() => onChoose(o.id)}
              >
                <span className="choose-icon" aria-hidden="true">
                  {o.icon}
                </span>
                <span className="choose-text">
                  <span className="choose-name">
                    {o.label}
                    {o.id === suggested && <span className="mini-tag">Suggested</span>}
                    {o.state && <span className="choose-state">{o.state}</span>}
                  </span>
                  <span className="choose-desc">{o.off ?? o.text}</span>
                </span>
                <kbd aria-hidden="true">{o.key}</kbd>
              </button>
            </li>
          ))}
        </ul>
        <p className="choose-hint dim">
          <kbd>Enter</kbd> opens the highlighted one · <kbd>↑</kbd> <kbd>↓</kbd> pick another · <kbd>Esc</kbd> goes back
          {total > 1 && (
            <>
              {' '}
              · <kbd>←</kbd> <kbd>→</kbd> other drafts
            </>
          )}{' '}
          · the bar’s switch changes it later
        </p>
      </section>

      <aside className="choose-preview" aria-label={`First page of ${draft.name}`}>
        {/* Only the draft in front flies to and from the Table. */}
        <span
          className={front ? 'choose-page vt' : 'choose-page'}
          style={{ aspectRatio: String(draft.layout.page.widthPt / draft.layout.page.heightPt), '--vt': `d-${draft.id}` } as CSSProperties}
        >
          <PageSheet draft={draft} />
          <DraftActions
            {...acts}
            draftId={draft.id}
            name={draft.label ?? numbered}
            writing={!!writing}
            onRename={() => {
              const field = section.current?.querySelector<HTMLElement>('.project-name');
              if (field) typeOver(field);
            }}
          />
        </span>
      </aside>
    </>
  );
}
