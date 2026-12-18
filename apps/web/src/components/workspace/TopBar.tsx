// The bar across the top of every screen. Its left end says where you are, as the way back out: Projects (the Shelf),
// then the project (its Table), then the draft on the Desk. On the Desk its middle holds the lens: Read, Triage,
// Compare or Write, four ways of looking at the same draft (the draft compared against is on the stage, AgainstPicker).
// Its right end holds Settings.
import { BookOpen, ChevronLeft, ChevronRight, GalleryVerticalEnd, GitCompareArrows, PenLine, Settings } from 'lucide-react';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Project, ProjectDraft } from '../../model.ts';
import type { Lens } from '../SidePanel.tsx';
import { LENS_ORDER } from './lensSlide.ts';

export interface Crumb {
  label: string;
  /** Left out for where you are now. */
  onClick?: () => void;
}

/** Whether the bar's middle is on its way out, and how it says it has gone. */
const BarLeaving = createContext<{ leaving: boolean; gone: () => void }>({ leaving: false, gone: () => {} });

const STAYING = { leaving: false, gone: () => {} };

export function TopBar({ crumbs, middle, onHome, onSettings, settingsOpen }: { crumbs: Crumb[]; middle?: ReactNode; onHome: () => void; onSettings: () => void; settingsOpen: boolean }) {
  // A middle taken away (the Desk left) stays, inert, until it has played its way out; one that comes back is a new
  // one, and plays its way in again.
  const [had, setHad] = useState(!!middle);
  const [leavingNode, setLeavingNode] = useState<ReactNode>(null);
  const [round, setRound] = useState(0);
  const last = useRef<ReactNode>(middle);
  if (!!middle !== had) {
    setHad(!!middle);
    if (middle) {
      setLeavingNode(null);
      setRound((r) => r + 1);
    } else setLeavingNode(last.current);
  }
  useEffect(() => {
    if (middle) last.current = middle;
  });
  const [gone] = useState(() => () => setLeavingNode(null));
  const shown = middle || leavingNode;
  // On a phone the crumbs have no room: one step back up (the project from a draft, Projects from a project) is a
  // back button at the left, as an iPhone app has (phone.css).
  const up = crumbs.slice(0, -1).findLast((c) => c.onClick);

  return (
    <header className="ws-bar">
      <nav className={up ? 'ws-crumbs with-up' : 'ws-crumbs'} aria-label="Where you are">
        {up && (
          <button className="icon-btn ws-up" onClick={up.onClick} aria-label={`Back to ${up.label}`} title={`Back to ${up.label}`}>
            <ChevronLeft size={22} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        <button className="ws-brand" onClick={onHome} aria-label="Redline: all projects" title="All projects">
          <span className="sidebar-mark" aria-hidden="true">
            R
          </span>
        </button>
        {crumbs.map((c, i) => (
          <span className="ws-crumb-item" key={`${i}:${c.label}`}>
            {i > 0 && <ChevronRight className="ws-crumb-sep" size={14} strokeWidth={1.7} aria-hidden="true" />}
            {c.onClick ? (
              <button className="ws-crumb" onClick={c.onClick}>
                {c.label}
              </button>
            ) : (
              <span className="ws-crumb here" aria-current="page">
                {c.label}
              </span>
            )}
          </span>
        ))}
      </nav>
      <div className="ws-bar-mid">
        {shown && (
          <BarLeaving.Provider key={round} value={middle ? STAYING : { leaving: true, gone }}>
            <div className="ws-bar-mid-in" inert={!middle}>
              {shown}
            </div>
          </BarLeaving.Provider>
        )}
      </div>
      <div className="ws-bar-end">
        <button className={settingsOpen ? 'icon-btn on' : 'icon-btn'} onClick={onSettings} aria-label="Settings" title="Settings" aria-pressed={settingsOpen}>
          <Settings size={17} strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}

const LENS_INFO: Record<Lens, { label: string; icon: ReactNode; key: string }> = {
  triage: { label: 'Triage', icon: <GalleryVerticalEnd size={14} strokeWidth={1.7} aria-hidden="true" />, key: 'T' },
  read: { label: 'Read', icon: <BookOpen size={14} strokeWidth={1.7} aria-hidden="true" />, key: 'R' },
  compare: { label: 'Compare', icon: <GitCompareArrows size={14} strokeWidth={1.7} aria-hidden="true" />, key: 'C' },
  write: { label: 'Write', icon: <PenLine size={14} strokeWidth={1.7} aria-hidden="true" />, key: 'W' },
};
// In the order lensSlide.ts slides by, so a lens further right comes in from the right.
const LENSES = LENS_ORDER.map((id) => ({ id, ...LENS_INFO[id] }));

/**
 * The lens: a radio group, as the design system's segmented control (arrows move the choice), with Triage and Compare
 * off for a draft that has nothing before it. The draft compared against is on the stage, not here (AgainstPicker).
 * With no lens chosen (`lens` null: the chooser in front of the Desk), every lens is a way in and none is checked.
 */
export function LensSwitch({
  lens,
  onLens,
  project,
  subject,
}: {
  lens: Lens | null;
  onLens: (lens: Lens) => void;
  project: Project;
  subject: ProjectDraft;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const earlier = project.drafts.slice(0, project.drafts.indexOf(subject));
  const able = (l: Lens) => (l !== 'compare' && l !== 'triage') || earlier.length > 0;
  function onKey(e: KeyboardEvent) {
    const open = LENSES.filter((l) => able(l.id));
    const i = open.findIndex((l) => l.id === lens);
    if (i < 0) return;
    const to = e.key === 'ArrowRight' ? Math.min(open.length - 1, i + 1) : e.key === 'ArrowLeft' ? Math.max(0, i - 1) : -1;
    if (to < 0 || to === i) return;
    e.preventDefault();
    onLens(open[to]!.id);
  }

  // Opening, the switch unfolds from the chosen lens; leaving the Desk, it folds back into it and away (fold, below).
  const fold = useRef<Fold | null>(null);
  useLayoutEffect(() => {
    fold.current = ref.current && playFold(ref.current, 'in');
    return () => {
      fold.current?.stop();
      fold.current = null;
    };
  }, []);
  const { leaving, gone } = useContext(BarLeaving);
  useLayoutEffect(() => {
    if (!leaving) return;
    fold.current?.stop();
    const f = ref.current && playFold(ref.current, 'out');
    fold.current = f;
    if (!f) return gone();
    let live = true;
    void f.done.then((finished) => finished && live && gone());
    return () => {
      live = false;
    };
  }, [leaving, gone]);

  // The chosen lens keeps the focus when the choice moves (by the arrows, or a click on another).
  useEffect(() => {
    if (ref.current?.contains(document.activeElement)) ref.current.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [lens]);

  return (
    <div className="ws-lens">
      <div className="segmented ws-lens-switch" role="radiogroup" aria-label="How to look at this draft" ref={ref} onKeyDown={onKey}>
        {LENSES.map((l) => (
          <button
            key={l.id}
            role="radio"
            aria-checked={l.id === lens}
            tabIndex={l.id === lens || lens === null ? 0 : -1}
            className={l.id === lens ? 'on' : undefined}
            disabled={!able(l.id)}
            title={able(l.id) ? `${l.label} (${l.key})` : 'The first draft has nothing before it to compare with'}
            onClick={() => l.id !== lens && onLens(l.id)}
            aria-label={l.label}
          >
            {l.icon}
            {/* Its own box, so a phone can show only the chosen lens's name (phone.css); the button keeps the name above. */}
            <span className="ws-lens-name">{l.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

interface Fold {
  /** Whether it played to its end (false if stopped first). */
  done: Promise<boolean>;
  stop: () => void;
}

/**
 * The lens switch unfolding from the chosen lens (owner, 2026-12-18), or folding back into it: one timeline, played
 * forwards to open and backwards to leave. Forwards: the track hugs the chosen lens with no padding and drops in from
 * above with it, fading in; a beat later it opens to its full width and padding, the lenses sliding back to their
 * places, and the others fade in. Measured, so it is played from here. Null when
 * motion is reduced or no lens is chosen.
 */
/** How much of the usual durations the fold takes. */
const PACE = 0.7;

function playFold(track: HTMLElement, way: 'in' | 'out'): Fold | null {
  const sel = track.querySelector<HTMLElement>('[aria-checked="true"]');
  if (!sel || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const root = getComputedStyle(document.documentElement);
  // The usual durations, played at 0.7 of their length: a bit quicker than the tokens (owner, 2026-12-18).
  const ms = (name: string) => (parseFloat(root.getPropertyValue(name)) || 0) * PACE;
  // Every part moves on the one curve, --ease (0.55, 0, 0.17, 1), both ways (owner, 2026-12-18). Played backwards a
  // curve runs mirrored, so the way out is laid down on the mirror, --ease-back (0.83, 0, 0.45, 1), and comes out on --ease.
  const easing =
    way === 'in'
      ? root.getPropertyValue('--ease').trim() || 'cubic-bezier(0.55, 0, 0.17, 1)'
      : root.getPropertyValue('--ease-back').trim() || 'cubic-bezier(0.83, 0, 0.45, 1)';
  const drop = ms('--t-panel');
  const open = ms('--t-move');
  const at = drop + 100;

  const box = track.getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
  const shift = sel.getBoundingClientRect().left - box.left - pad;
  const hug = sel.getBoundingClientRect().width;
  const buttons = [...track.querySelectorAll<HTMLElement>(':scope > button')];
  // Each lens keeps the width it has laid out, not its own (they share the track's evenly).
  buttons.forEach((b) => (b.style.width = `${b.getBoundingClientRect().width}px`));

  // [element, keyframes, start, duration] on the forward timeline.
  const parts: [HTMLElement, PropertyIndexedKeyframes, number, number][] = [
    [track, { opacity: [0, 1], translate: ['0 -16px', '0 0'] }, 0, drop],
    [track, { width: [`${hug}px`, `${box.width}px`], padding: ['0px', `${pad}px`] }, at, open],
    ...buttons.map((b): [HTMLElement, PropertyIndexedKeyframes, number, number] => [b, { translate: [`${-shift}px 0`, '0px 0'] }, at, open]),
    ...buttons
      .filter((b) => b !== sel)
      .map((b): [HTMLElement, PropertyIndexedKeyframes, number, number] => [b, { opacity: ['0', getComputedStyle(b).opacity] }, at + open * 0.25, open]),
  ];
  // Every part ends together, so played backwards they all start together.
  const end = Math.max(...parts.map(([, , start, d]) => start + d));
  track.classList.add('unfolding');
  const played = parts.map(([el, keyframes, start, duration]) =>
    el.animate(keyframes, { duration, delay: start, endDelay: end - start - duration, easing, fill: way === 'in' ? 'backwards' : 'both' }),
  );
  if (way === 'out') played.forEach((a) => a.reverse());

  const tidy = () => {
    track.classList.remove('unfolding');
    buttons.forEach((b) => (b.style.width = ''));
  };
  let stopped = false;
  return {
    done: Promise.all(played.map((a) => a.finished)).then(
      () => {
        // Folded away, it stays folded until it is taken out.
        if (!stopped && way === 'in') tidy();
        return !stopped;
      },
      () => false,
    ),
    stop: () => {
      stopped = true;
      played.forEach((a) => a.cancel());
      tidy();
    },
  };
}
