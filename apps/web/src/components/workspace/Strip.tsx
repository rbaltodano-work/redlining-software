// The strip: the Table's row of drafts, shrunk to the foot of the Desk, so every draft stays one click away while one
// is being read, compared or rewritten. The draft on the page stands tall; the draft it is compared with carries a
// "vs" flag, and a line under the strip joins the two. A click looks at a draft (dragging along the strip flips
// through them, the page staying at the same paragraph); Shift+click compares the draft on the page against that one.
// Between two neighbours, what that round changed, which opens it. At the end, the draft being written and the place
// for the next one.
import { PenLine, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { Project, ProjectDraft, Run } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import type { Lens } from '../SidePanel.tsx';
import { shortName } from '../TimelinePage.tsx';
import { formatCount } from '../ui.tsx';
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

  // The draft on the page stays in sight on a long strip.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    row.current?.querySelector('.strip-draft.subject, .strip-draft.wip.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [subjectId, lens]);

  return (
    <footer className={flown ? 'ws-strip flown' : 'ws-strip'} aria-label="This project's drafts">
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
                  title={`Compare ${name(round.b)} with ${name(round.a)}`}
                >
                  <span className="added">+{formatCount(round.redline.stats.wordsInserted)}</span>
                  <span className="removed">−{formatCount(round.redline.stats.wordsDeleted)}</span>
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
                <span className="strip-page vt" style={{ aspectRatio: String(d.layout.page.widthPt / d.layout.page.heightPt), '--vt': `d-${d.id}` } as CSSProperties}>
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
    </footer>
  );
}
