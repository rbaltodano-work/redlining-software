// The strip: the Table's row of drafts, shrunk to the foot of the Desk, so every draft stays one click away while one
// is being read, compared or rewritten. The draft on the page stands tall; the draft it is compared with carries a
// "vs" flag, and a line under the strip joins the two. A click looks at a draft (dragging along the strip flips
// through them, the page staying at the same paragraph); Shift+click compares the draft on the page against that one.
// Between two neighbours, a line: pointed at, a tip trailing the pointer says what that round changed, and a click
// opens it. At the end, the draft being written and the place for the next one.
// At rest it is the old timeline's line of dots, small, floating over the foot of the page; pointed at (or tabbed
// into) it opens into the pages, and stays open while its "Next draft" menu is up (held).
import { PenLine, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Project, ProjectDraft, Run } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import type { Lens } from '../SidePanel.tsx';
import { Odometer, shortName } from '../TimelinePage.tsx';
import { useTipPresence } from '../tipPresence.ts';
import { formatCount, plural } from '../ui.tsx';
import { roundsOf } from './rounds.ts';
import { useFlown } from './zoom.ts';

export function Strip({
  project,
  runs,
  subjectId,
  baselineId,
  lens,
  onSubject,
  onBaseline,
  onOpenPair,
  onWrite,
  onAdd,
  held = false,
}: {
  project: Project;
  runs: Run[];
  /** The draft on the page. */
  subjectId: number;
  /** The draft it is compared with, when the Compare lens is on. */
  baselineId: number | null;
  lens: Lens;
  onSubject: (id: number) => void;
  onBaseline: (id: number) => void;
  onOpenPair: (a: ProjectDraft, b: ProjectDraft) => void;
  /** Writes the next draft from this one (or carries on with the one under way from it). */
  onWrite: (baseId: number) => void;
  /** The next draft: opens the menu to upload or write it. */
  onAdd: (anchor: HTMLElement) => void;
  /** Keeps the strip open (its menu is up). */
  held?: boolean;
}) {
  const { drafts } = project;
  const flown = useFlown();
  const rounds = useMemo(() => roundsOf(project, runs), [project, runs]);
  const name = (d: ProjectDraft) => shortName(d.name, project.name);
  const working = project.inProgress ?? [];
  const at = drafts.findIndex((d) => d.id === subjectId);
  const vs = baselineId === null ? -1 : drafts.findIndex((d) => d.id === baselineId);
  const lo = Math.min(at, vs);
  const hi = Math.max(at, vs);
  const comparing = lens === 'compare' && vs >= 0;
  const writing = lens === 'write';

  // Dragging along the strip flips through the drafts as the pointer passes over them.
  const dragging = useRef(false);
  useEffect(() => {
    const up = () => (dragging.current = false);
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, []);

  // The round under the pointer, for the tip; the pointer itself is kept in a ref, so following it renders nothing.
  const [tipAt, setTipAt] = useState<number | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const tipShow = useTipPresence(tipAt);
  const tipRound = tipShow.shown === null ? undefined : rounds[tipShow.shown - 1];

  // The draft on the page stays in sight on a long strip.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.querySelector('.strip-draft.subject, .strip-draft.wip.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [subjectId, lens]);

  return (
    <footer className={['ws-strip', flown && 'flown', held && 'held'].filter(Boolean).join(' ')} aria-label="This project's drafts">
      <div className="strip-row" ref={row}>
        {drafts.map((d, i) => {
          const round = rounds[i - 1];
          const subject = i === at && !writing;
          const baseline = comparing && i === vs;
          const from = writing && i === at;
          const cls = ['strip-draft', subject && 'subject', baseline && 'baseline', from && 'from'].filter(Boolean).join(' ');
          return (
            <div className="strip-cell" key={d.id}>
              {round && (
                <button
                  className={comparing && i > lo && i <= hi ? 'strip-gap in-range' : 'strip-gap'}
                  onClick={() => onOpenPair(round.a, round.b)}
                  onPointerEnter={(e) => {
                    pointer.current = { x: e.clientX, y: e.clientY };
                    setTipAt(i);
                  }}
                  onPointerMove={(e) => (pointer.current = { x: e.clientX, y: e.clientY })}
                  onPointerLeave={() => setTipAt((at) => (at === i ? null : at))}
                  aria-label={`Compare ${name(round.b)} with ${name(round.a)}: ${formatCount(round.redline.stats.wordsInserted)} words added, ${formatCount(round.redline.stats.wordsDeleted)} removed`}
                >
                  {round.unseen > 0 && <i className="strip-due" aria-label={`${round.unseen} changes not read yet`} />}
                </button>
              )}
              <button
                className={cls}
                aria-current={subject ? 'true' : undefined}
                aria-label={`${d.name}${subject ? ', on the page' : ''}${baseline ? ', compared against' : ''}`}
                title={subject ? d.name : `${d.name} · Shift+click to compare against it`}
                onPointerDown={(e) => {
                  if (e.button === 0 && !e.shiftKey) dragging.current = true;
                }}
                onPointerEnter={() => {
                  if (dragging.current && d.id !== subjectId) onSubject(d.id);
                }}
                onClick={(e) => {
                  if (e.shiftKey && d.id !== subjectId) onBaseline(d.id);
                  else if (d.id !== subjectId || writing) onSubject(d.id);
                }}
              >
                <span className="strip-page vt" style={{ '--ar': String(d.layout.page.widthPt / d.layout.page.heightPt), '--vt': `d-${d.id}` } as CSSProperties}>
                  <PageSheet draft={d} />
                </span>
                <span className="strip-label">
                  <b>{formatCount(i + 1)}</b>
                  <span>{name(d)}</span>
                </span>
                {baseline && <span className="strip-flag">vs</span>}
                {from && <span className="strip-flag from">from</span>}
              </button>
            </div>
          );
        })}

        {working.map((w) => {
          const on = writing && w.baseId === subjectId;
          return (
            <div className="strip-cell" key={`wip-${w.baseId}`}>
              <span className="strip-gap wip" aria-hidden="true" />
              <button className={on ? 'strip-draft wip on' : 'strip-draft wip'} onClick={() => !on && onWrite(w.baseId)} title={`${w.name} · being written`} aria-current={on ? 'true' : undefined}>
                <span className="strip-page">
                  <PenLine size={16} strokeWidth={1.6} aria-hidden="true" />
                </span>
                <span className="strip-label">
                  <span>{shortName(w.name, project.name)}</span>
                </span>
              </button>
            </div>
          );
        })}

        {/* Writing a draft that hasn't been saved yet (nothing typed): it still has its place on the strip. */}
        {writing && !working.some((w) => w.baseId === subjectId) && (
          <div className="strip-cell">
            <span className="strip-gap wip" aria-hidden="true" />
            <span className="strip-draft wip on" aria-current="true">
              <span className="strip-page">
                <PenLine size={16} strokeWidth={1.6} aria-hidden="true" />
              </span>
              <span className="strip-label">
                <span>New draft</span>
              </span>
            </span>
          </div>
        )}

        <div className="strip-cell">
          <span className="strip-gap next" aria-hidden="true" />
          <button className="strip-draft next" onClick={(e) => onAdd(e.currentTarget)} aria-haspopup="menu" title="Add the next draft">
            <span className="strip-page">
              <Plus size={18} strokeWidth={1.6} aria-hidden="true" />
            </span>
            <span className="strip-label">
              <span>Next draft</span>
            </span>
          </button>
        </div>
      </div>
      {tipRound && <GapTip turn={tipShow.shown!} leaving={tipShow.leaving} pointer={pointer} added={tipRound.redline.stats.wordsInserted} removed={tipRound.redline.stats.wordsDeleted} unseen={tipRound.unseen} to={name(tipRound.b)} />}
    </footer>
  );
}

/**
 * The round under the pointer, in the timeline's dark card (app.css .timeline-tip): its words added and removed, rolling
 * like an odometer, the draft it led to, and how many of its changes are still to read. It rides above the pointer, trailing
 * it as if on a short string (each frame it closes a share of the gap), kept inside the window. The Table's gaps use it
 * too, with a line of detail (how many changes, how many days).
 */
export function GapTip({
  pointer,
  added,
  removed,
  unseen,
  to,
  detail,
  turn,
  leaving = false,
}: {
  pointer: MutableRefObject<{ x: number; y: number }>;
  added: number;
  removed: number;
  unseen: number;
  to: string;
  /** A quieter line under the drafts. */
  detail?: string;
  /** Which round it's for, when one card moves from round to round: a new one pops its counts and rolls them up
   * from 0 again, while the card itself stays (so it doesn't fade out and in between neighbours). */
  turn?: number;
  /** Fading out (useTipPresence). */
  leaving?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = { ...pointer.current };
    let raf = 0;
    const step = () => {
      const t = pointer.current;
      const k = reduce ? 1 : 0.2;
      at.x += (t.x - at.x) * k;
      at.y += (t.y - at.y) * k;
      const w = el.offsetWidth;
      el.style.left = `${Math.max(8, Math.min(at.x - w / 2, window.innerWidth - w - 8))}px`;
      el.style.top = `${Math.max(8, at.y - el.offsetHeight - 16)}px`;
      raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [pointer]);
  return createPortal(
    <div className={leaving ? 'timeline-tip strip-tip leaving' : 'timeline-tip strip-tip'} ref={ref} aria-hidden="true">
      <span className="timeline-diff" key={turn}>
        {added === 0 && removed === 0 ? (
          'No changes'
        ) : (
          <>
            <span className="added">
              +<Odometer value={added} />
            </span>
            <span className="removed">
              −<Odometer value={removed} />
            </span>
          </>
        )}
      </span>
      <span className="timeline-tip-date">→ {to}</span>
      {detail && <span className="timeline-source">{detail}</span>}
      {unseen > 0 && <span className="strip-tip-due">{plural(unseen, 'change')} to read</span>}
    </div>,
    document.body,
  );
}
