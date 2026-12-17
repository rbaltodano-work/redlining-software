// The bar across the top of every screen. Its left end says where you are, as the way back out: Projects (the Shelf),
// then the project (its Table), then the draft on the Desk. On the Desk its middle holds the lens: Read, Triage,
// Compare or Write, four ways of looking at the same draft, and beside Triage and Compare the draft compared against,
// which can be any earlier one. Its right end holds Settings.
import { BookOpen, ChevronDown, ChevronRight, GalleryVerticalEnd, GitCompareArrows, PenLine, Settings } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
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

export function TopBar({ crumbs, middle, onHome, onSettings, settingsOpen }: { crumbs: Crumb[]; middle?: ReactNode; onHome: () => void; onSettings: () => void; settingsOpen: boolean }) {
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
      <div className="ws-bar-mid">{middle}</div>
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
