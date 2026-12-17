// A project's Home tab, laid out like a landing page: the latest draft's first page (the draft the project has got
// to), the project's name very large under it (typed into in place), its description (the same) and a New draft
// button as the page's call to action. Pointing at the page brings out its actions (review, add, compare); adding a
// draft grows it into the Compare page (App's growToCompare). Below the fold, which takes some scrolling to pass (an
// arrow says it's there), the project in more detail (ProjectDetails), rising in once it is passed. Above the name,
// which draft the page is and how recent; beside the button, what it changed since the one before (opening Review);
// behind the page, the earlier drafts' edges, one per draft.
import { compareDocuments } from '@redline/diff-core';
import { ArrowDown, ArrowRight, Columns2, FilePlus, GitMerge, ListChecks } from 'lucide-react';
import type { CSSProperties, RefObject } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { changeCount, dayNumber, formatDay, type DraftSide, type Project, type ProjectDraft, type Run } from '../model.ts';
import { PageSheet } from './DraftPage.tsx';
import { EditableName, leave, mark, show } from './ProjectHeader.tsx';
import { ProjectDetails } from './ProjectDetails.tsx';
import { shortName } from './TimelinePage.tsx';
import { formatCount, plural } from './ui.tsx';
import { useScrollGate } from './useScrollGate.ts';

export function ProjectHome({
  project,
  runs,
  onOpenPair,
  onContinue,
  onSetDate,
  onRename,
  onDescribe,
  onReview,
  onAddDraft,
  onCompareExisting,
  onCombine,
  onSetDraft,
  onRestore,
}: {
  project: Project;
  runs: Run[];
  /** The comparison of two drafts (a stretch of the timeline), at one of its changes if `block` is given. */
  onOpenPair: (original: ProjectDraft, revised: ProjectDraft, block?: number) => void;
  /** Two markups of the same draft, combined into the next draft (MergePage). */
  onCombine: () => void;
  onSetDraft: (draftId: number, info: { side?: DraftSide | null; milestone?: string }) => void;
  onRestore: (paragraph: number, text: string) => void;
  /** Back to writing a draft in progress, by the draft it was started from. */
  onContinue: (baseId: number) => void;
  onSetDate: (draftId: number, iso: string) => void;
  onRename: (name: string) => void;
  onDescribe: (description: string) => void;
  /** The latest draft's comparison with the one before it (the Review tab). */
  onReview: () => void;
  /** A newer draft for the project, compared with the latest: the preview grows into the Compare page's first page. */
  onAddDraft: () => void;
  /** Two drafts already in the project: the Compare page with the latest on the right, the other picked on a timeline. */
  onCompareExisting: () => void;
}) {
  const latest = project.drafts.at(-1);
  const previous = project.drafts.at(-2);
  const canReview = project.drafts.length > 1;
  const actions = [
    { label: 'Review Draft', Icon: ListChecks, onClick: onReview, disabled: !canReview },
    { label: 'Add New Draft', Icon: FilePlus, onClick: onAddDraft, disabled: false },
    { label: 'Compare Existing', Icon: Columns2, onClick: onCompareExisting, disabled: !canReview },
    { label: 'Combine Markups', Icon: GitMerge, onClick: onCombine, disabled: project.drafts.length < 3 },
  ];
  const scroller = useRef<HTMLElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);
  // The details are built (their drafts compared) just after the first screen has painted, not as the fold is
  // crossed, so the glide over doesn't stall; they stay hidden until revealed.
  const [built, setBuilt] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setBuilt(true), 120);
    return () => window.clearTimeout(t);
  }, []);
  // The latest round, for the line beside the button: the comparison already run, or worked out once the first
  // screen has painted (as the details are).
  const since = useMemo(() => {
    if (!latest || !previous) return null;
    const run = runs.find((r) => r.originalId === previous.id && r.revisedId === latest.id);
    if (!run && !built) return null;
    return run?.redline ?? compareDocuments(previous.doc, latest.doc);
  }, [latest, previous, runs, built]);
  // The details play their entrance each time they're reached: revealed on the way down, hidden again once the page
  // is back on the first screen.
  // The page dots (see PageDots), set straight on their element each frame rather than through React.
  const dots = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const fold = useScrollGate(
    scroller,
    hero,
    details,
    () => setRevealed(true),
    () => setRevealed(false),
    (p, top, rest) => {
      // The arrow goes as the details come in (it would otherwise show through the tabs once they're up).
      if (more.current) more.current.style.opacity = p > 0 ? String(Math.max(0, 1 - p * 4)) : '';
      const d = dots.current;
      const el = scroller.current;
      if (!d || !el) return;
      // The details' own scrolling: how much of them shows, and how far down them the page is.
      const span = el.scrollHeight - rest;
      const room = span - el.clientHeight;
      d.style.setProperty('--open', String(Math.round(p * 1000) / 1000));
      d.style.setProperty('--size', String(span > 0 ? Math.min(1, el.clientHeight / span) : 1));
      d.style.setProperty('--at', String(room > 0 ? Math.min(1, Math.max(0, (top - rest) / room)) : 0));
      d.dataset.page = p > 0.5 ? '2' : '1';
    },
  );

  return (
    <>
      <section className="project-home" ref={scroller}>
        <div className="project-home-hero" ref={hero}>
          {latest && (
            <div className="project-home-preview">
              <div className="project-home-page">
                {/* The earlier drafts' edges, peeking out behind the page: one per draft, at most three. */}
                <span className="project-home-stack" aria-hidden="true">
                  {project.drafts.slice(0, -1).slice(-3).map((d, i, all) => (
                    <span key={d.id} style={{ '--n': all.length - i } as CSSProperties} />
                  ))}
                </span>
                <span className="project-home-sheet" style={{ aspectRatio: String(latest.layout.page.widthPt / latest.layout.page.heightPt) }}>
                  <PageSheet draft={latest} />
                </span>
                {/* Out of the page's right side on hover or keyboard focus, one after another. */}
                <ul className="project-home-actions" aria-label="Latest draft">
                  {actions.map(({ label, Icon, onClick, disabled }, i) => (
                    <li key={label} style={{ '--i': i } as CSSProperties}>
                      <button className="btn" onClick={onClick} disabled={disabled}>
                        <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {latest && (
            <p className="project-home-meta">
              <strong>{shortName(latest.name, project.name)}</strong>
              <span aria-hidden="true">·</span>
              Dated {formatDay(latest.date.iso)}
              <span aria-hidden="true">·</span>
              {ago(latest.date.iso)}
            </p>
          )}
          <h1 className="project-home-title">
            <EditableName name={project.name} onRename={onRename} />
          </h1>
          <div className="project-home-intro">
            <EditableDescription text={project.description ?? ''} onChange={onDescribe} />
            <div className="project-home-cta-row">
              <button className="btn primary lg project-home-cta" onClick={onAddDraft}>
                <FilePlus size={16} strokeWidth={1.7} aria-hidden="true" />
                New draft
              </button>
              {previous && since && (
                <button className="project-home-since" onClick={onReview}>
                  <span>
                    {plural(changeCount(since), 'change')} since {shortName(previous.name, project.name)}
                  </span>
                  <span className="added">+{formatCount(since.stats.wordsInserted)}</span>
                  <span className="removed">−{formatCount(since.stats.wordsDeleted)}</span>
                  <ArrowRight size={14} strokeWidth={1.7} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
          <button className="project-home-more" ref={more} onClick={fold.pass} aria-label="More about this project">
            <ArrowDown size={26} strokeWidth={1} aria-hidden="true" />
          </button>
        </div>
        <section className={`project-home-details${revealed ? ' revealed' : ''}`} ref={details} aria-label="Project details">
          {(built || revealed) && <ProjectDetails project={project} runs={runs} onReview={onReview} onOpenPair={onOpenPair} onSetDate={onSetDate} onAddDraft={onAddDraft} onContinue={onContinue} onSetDraft={onSetDraft} onRestore={onRestore} revealed={revealed} />}
        </section>
      </section>
      <PageDots ref={dots} onFirst={fold.back} onNext={fold.pass} />
    </>
  );
}

/**
 * The scroll bar, as on a watch: a dot for each page at the right edge. On the first screen they're two dots, the
 * upper one lit; going over to the details, the lower one opens into a track as they come in, with a smaller thumb
 * inside it for scrolling through them. Driven by `--open`, `--size` and `--at`, set each frame by ProjectHome.
 */
export function PageDots({
  ref,
  onFirst,
  onNext,
  labels = ['Overview', 'Project details'],
}: {
  ref: RefObject<HTMLDivElement | null>;
  onFirst: () => void;
  onNext: () => void;
  /** What the two pages are called, for a screen reader. */
  labels?: [string, string];
}) {
  return (
    <div className="page-dots" ref={ref} data-page="1">
      <button className="page-dot" onClick={onFirst} aria-label={labels[0]} />
      <button className="page-dot page-dot-next" onClick={onNext} aria-label={labels[1]}>
        <span className="page-dot-thumb" />
      </button>
    </div>
  );
}

/**
 * The description, typed into in place like the name: a click puts the caret in the text, with no box around it.
 * Enter or leaving it saves (Shift+Enter breaks the line); Escape puts it back. Empty, it shows a faint prompt.
 */
export function EditableDescription({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el) show(el, text);
  }, [text]);
  function commit() {
    const el = ref.current;
    if (!el) return;
    const v = (el.innerText ?? '').replace(/\n{3,}/g, '\n\n').trim();
    show(el, v);
    if (v !== text) onChange(v);
  }
  return (
    <p
      ref={ref}
      className="project-home-desc project-desc"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label="Project description"
      data-placeholder="Add a description: the deal, the parties, what this round is about."
      onInput={(e) => mark(e.currentTarget)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          leave(e.currentTarget);
        } else if (e.key === 'Escape') {
          show(e.currentTarget, text);
          leave(e.currentTarget);
        }
      }}
    />
  );
}

/** How long ago a draft is dated, in days: "Today", "Yesterday", "12 days ago" (or ahead, "In 3 days"). */
function ago(iso: string): string {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const n = Math.round(dayNumber(today) - dayNumber(iso));
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n === -1) return 'Tomorrow';
  return n > 0 ? `${plural(n, 'day')} ago` : `In ${plural(-n, 'day')}`;
}
