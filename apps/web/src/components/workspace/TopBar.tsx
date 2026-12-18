// The bar across the top of every screen. Its left end says where you are, as the way back out: Projects (the Shelf),
// then the project (its Table), then the draft on the Desk. On the Desk its middle holds the lens: Read, Triage,
// Compare or Write, four ways of looking at the same draft, and beside Triage and Compare the draft compared against,
// which can be any earlier one. Its right end holds Settings.
import { BookOpen, ChevronDown, ChevronRight, GalleryVerticalEnd, GitCompareArrows, PenLine, Settings } from 'lucide-react';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Project, ProjectDraft } from '../../model.ts';
import { DraftMenu, popupMs } from '../DraftPage.tsx';
import type { Lens } from '../SidePanel.tsx';
import { shortName } from '../TimelinePage.tsx';
import { titleCase } from '../ui.tsx';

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

  return (
    <header className="ws-bar">
      <nav className="ws-crumbs" aria-label="Where you are">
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

const LENSES: { id: Lens; label: string; icon: ReactNode; key: string }[] = [
  { id: 'read', label: 'Read', icon: <BookOpen size={14} strokeWidth={1.7} aria-hidden="true" />, key: 'R' },
  { id: 'triage', label: 'Triage', icon: <GalleryVerticalEnd size={14} strokeWidth={1.7} aria-hidden="true" />, key: 'T' },
  { id: 'compare', label: 'Compare', icon: <GitCompareArrows size={14} strokeWidth={1.7} aria-hidden="true" />, key: 'C' },
  { id: 'write', label: 'Write', icon: <PenLine size={14} strokeWidth={1.7} aria-hidden="true" />, key: 'W' },
];

/**
 * The lens: a radio group, as the design system's segmented control (arrows move the choice), with Triage and Compare
 * off for a draft that has nothing before it. Beside them, the draft compared against: a menu of the earlier ones.
 * With no lens chosen (`lens` null: the chooser in front of the Desk), every lens is a way in and none is checked.
 */
export function LensSwitch({
  lens,
  onLens,
  project,
  subject,
  against,
  onAgainst,
}: {
  lens: Lens | null;
  onLens: (lens: Lens) => void;
  project: Project;
  subject: ProjectDraft;
  /** The draft compared against; null when there is nothing before the subject. */
  against: ProjectDraft | null;
  onAgainst: (id: number) => void;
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

  const btn = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<'open' | 'leaving' | null>(null);
  useEffect(() => {
    if (menu !== 'leaving') return;
    const t = window.setTimeout(() => setMenu(null), popupMs());
    return () => window.clearTimeout(t);
  }, [menu]);
  const close = () => setMenu((m) => (m === 'open' ? 'leaving' : m));
  const name = (d: ProjectDraft) => titleCase(shortName(d.name, project.name));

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
          >
            {l.icon}
            {l.label}
          </button>
        ))}
      </div>
      {(lens === 'compare' || lens === 'triage') && against && (
        <>
          <button
            ref={btn}
            type="button"
            className={menu === 'open' ? 'ws-against on' : 'ws-against'}
            aria-haspopup="listbox"
            aria-expanded={menu === 'open'}
            aria-label={`Compared against ${name(against)}. Choose another draft`}
            onClick={() => (menu === 'open' ? close() : setMenu('open'))}
            disabled={earlier.length < 2}
          >
            <span className="ws-against-vs">vs</span>
            {name(against)}
            {earlier.length > 1 && <ChevronDown size={14} strokeWidth={1.7} aria-hidden="true" />}
          </button>
          {menu && (
            <DraftMenu
              anchor={btn}
              place="under"
              leaving={menu === 'leaving'}
              label="Compared"
              name="Compare against"
              choices={{
                drafts: earlier,
                otherId: null,
                numberOf: (d) => project.drafts.indexOf(d) + 1,
                nameOf: (d) => shortName(d.name, project.name),
                onChoose: () => {},
                onPoint: () => {},
              }}
              current={against.id}
              onChoose={(d) => {
                onAgainst(d.id);
                close();
              }}
              onClose={(refocus) => {
                close();
                if (refocus) btn.current?.focus({ preventScroll: true });
              }}
            />
          )}
        </>
      )}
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
 * places, and the others (and the draft compared against) fade in. Measured, so it is played from here. Null when
 * motion is reduced or no lens is chosen.
 */
function playFold(track: HTMLElement, way: 'in' | 'out'): Fold | null {
  const sel = track.querySelector<HTMLElement>('[aria-checked="true"]');
  if (!sel || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const root = getComputedStyle(document.documentElement);
  const ms = (name: string) => parseFloat(root.getPropertyValue(name)) || 0;
  const easing = root.getPropertyValue('--ease').trim() || 'ease';
  const drop = ms('--t-panel');
  const open = ms('--t-move');
  const at = drop + 140;

  const box = track.getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
  const shift = sel.getBoundingClientRect().left - box.left - pad;
  const hug = sel.getBoundingClientRect().width;
  const buttons = [...track.querySelectorAll<HTMLElement>(':scope > button')];
  // Each lens keeps the width it has laid out, not its own (they share the track's evenly).
  buttons.forEach((b) => (b.style.width = `${b.getBoundingClientRect().width}px`));
  const against = track.parentElement?.querySelector<HTMLElement>('.ws-against') ?? null;
  const againstRoom = against ? against.getBoundingClientRect().width + (parseFloat(getComputedStyle(track.parentElement!).columnGap) || 0) : 0;

  // [element, keyframes, start, duration] on the forward timeline.
  const parts: [HTMLElement, PropertyIndexedKeyframes, number, number][] = [
    [track, { opacity: [0, 1], translate: ['0 -16px', '0 0'] }, 0, drop],
    [track, { width: [`${hug}px`, `${box.width}px`], padding: ['0px', `${pad}px`] }, at, open],
    ...buttons.map((b): [HTMLElement, PropertyIndexedKeyframes, number, number] => [b, { translate: [`${-shift}px 0`, '0px 0'] }, at, open]),
    ...buttons
      .filter((b) => b !== sel)
      .map((b): [HTMLElement, PropertyIndexedKeyframes, number, number] => [b, { opacity: ['0', getComputedStyle(b).opacity] }, at + open * 0.25, open]),
  ];
  if (against) {
    against.style.pointerEvents = 'none';
    parts.push([against, { marginLeft: [`${-againstRoom}px`, '0px'] }, at, open], [against, { opacity: [0, 1], scale: [0.9, 1] }, at + open * 0.5, ms('--t-popup')]);
  }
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
    if (against) against.style.pointerEvents = '';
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
