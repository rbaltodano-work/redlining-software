// The Table: one project, every draft laid out in a row as a page, oldest on the left, and between each two the
// changes of that round drawn as ribbons from where they were in the earlier draft to where they are in the later
// one. A page's edge stands for the whole draft, top to bottom, so the ribbons show where in the document each round
// was fought, and how much. A page opens its draft on the Desk; a ribbon opens that change; the figures under a gap
// open the round. (The ribbons are shelved for now, behind SHOW_RIBBONS: a dotted line stands between the pages, its
// card saying what the round changed.) After the latest draft: the draft being written here (if any), then the place the next one goes,
// dropped in as a file or written from the latest. Under the row, the Record: the history read as Git reads a
// repository's (HistoryTools), one view at a time.
import { summarizeChanges, type ChangeSummary, type Paragraph } from '@redline/diff-core';
import { ArrowDown, ArrowRight, FlaskConical, GitMerge, ListChecks, PenLine, Upload } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { changeCount, formatDay, formatSaved, sideLabel, type DraftSide, type Project, type ProjectDraft, type Run } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import { DraftSides, ReopenedPoints, SearchDrafts, WhoWroteWhat } from '../HistoryTools.tsx';
import { EditableName } from '../ProjectHeader.tsx';
import { EditableDescription, PageDots } from '../ProjectHome.tsx';
import { shortName } from '../TimelinePage.tsx';
import { formatCount, plural } from '../ui.tsx';
import { useScrollGate } from '../useScrollGate.ts';
import { bandsOf, daysBetween, redlineOf, roundsOf, type Band, type Round } from './rounds.ts';
import { GapTip } from './Strip.tsx';
import { useFlown } from './zoom.ts';

const DOCX = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** The ribbons between the pages, their figures under them and the legend: shelved for now (owner's call, 2026-12-17),
 *  their code kept. In their place a dotted line, whose card says what the round changed. Set to true to bring them back. */
const SHOW_RIBBONS = false;

type Record_ = 'clauses' | 'reopened' | 'search' | 'wording' | 'drafts';

export function Table({
  project,
  runs,
  onOpenDraft,
  onOpenPair,
  onWrite,
  onFiles,
  onSample,
  onCombine,
  onRename,
  onDescribe,
  onSetDraft,
  onRestore,
}: {
  project: Project;
  runs: Run[];
  /** A draft on the Desk: compared with the one before it, or read if it is the first. */
  onOpenDraft: (draft: ProjectDraft) => void;
  /** Two drafts compared on the Desk, at one of the changes if `block` is given. */
  onOpenPair: (a: ProjectDraft, b: ProjectDraft, block?: number) => void;
  /** The next draft written here, from this draft (or carried on with, if one is under way from it). */
  onWrite: (baseId: number) => void;
  /** Drafts dropped in or chosen as files: added to the project. */
  onFiles: (files: File[]) => void;
  /** A made-up next draft, for trying things out. */
  onSample: () => void;
  onCombine: () => void;
  onRename: (name: string) => void;
  onDescribe: (description: string) => void;
  onSetDraft: (draftId: number, info: { side?: DraftSide | null; milestone?: string }) => void;
  onRestore: (paragraph: number, text: string) => void;
}) {
  const { drafts } = project;
  const rounds = useMemo(() => roundsOf(project, runs), [project, runs]);
  const name = (d: ProjectDraft) => shortName(d.name, project.name);
  const latest = drafts.at(-1);
  const first = drafts[0];
  const lastRound = rounds.at(-1);
  const working = project.inProgress ?? [];
  const toReview = rounds.reduce((n, r) => n + r.unseen, 0);
  const picker = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const flown = useFlown();

  // The row fits the window when it can: the pages take the height that lets every draft show at once, between a
  // floor (below which the row scrolls sideways instead, opening at its latest end) and what the window's height allows.
  const wrap = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const legend = useRef<HTMLParagraphElement>(null);
  const [size, setSize] = useState<{ h: number; gap: number } | null>(null);
  const ratios = useMemo(() => {
    const ratio = (d: ProjectDraft) => d.layout.page.widthPt / d.layout.page.heightPt;
    const last = drafts.at(-1);
    return [...drafts.map(ratio), ...working.flatMap((w) => drafts.filter((d) => d.id === w.baseId).map(ratio)), last ? ratio(last) : 0.707];
  }, [drafts, working]);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const clamp = (lo: number, v: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const fit = () => {
      const w = el.clientWidth;
      const gap = clamp(72, w * 0.09, 148);
      // The drafts are the first screen, all of it (the Record is past the fold): the pages get the height it has
      // left under the heading, less the row's own spacing and captions, the legend and the arrow at the foot.
      const screen = scroller.current?.clientHeight ?? window.innerHeight;
      const taken = (head.current?.offsetHeight ?? 0) + (parseFloat(getComputedStyle(el).marginTop) || 0) + ROW_CHROME + (legend.current ? legend.current.offsetHeight + 20 : 0) + FOOT;
      const tallest = clamp(200, screen - taken, 520);
      const room = w - 2 * clamp(24, w * 0.05, 72) - (ratios.length - 2) * gap - clamp(36, w * 0.04, 64);
      const h = Math.round(clamp(Math.min(tallest, 250), room / ratios.reduce((n, r) => n + r, 0), tallest));
      setSize((s) => (s && s.h === h && s.gap === gap ? s : { h, gap }));
    };
    fit();
    const ro = new ResizeObserver(fit);
    for (const part of [el, scroller.current, head.current]) if (part) ro.observe(part);
    window.addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [ratios]);
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (size && row.current) row.current.scrollLeft = row.current.scrollWidth;
  }, [size === null]); // eslint-disable-line react-hooks/exhaustive-deps
  // A row longer than the window fades out at whichever end has more drafts past it.
  const [more, setMore] = useState({ start: false, end: false });
  useLayoutEffect(() => {
    const r = row.current;
    if (!r || !size) return;
    const read = () => {
      const start = r.scrollLeft > 4;
      const end = r.scrollLeft + r.clientWidth < r.scrollWidth - 4;
      setMore((m) => (m.start === start && m.end === end ? m : { start, end }));
    };
    read();
    r.addEventListener('scroll', read, { passive: true });
    return () => r.removeEventListener('scroll', read);
  }, [size, ratios]);

  // Scrolling sideways along the row is the row's own: it doesn't push at the fold under it.
  useEffect(() => {
    const r = row.current;
    if (!r) return;
    const sideways = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) e.stopPropagation();
    };
    r.addEventListener('wheel', sideways, { passive: true });
    return () => r.removeEventListener('wheel', sideways);
  }, []);

  // The Crown Fold (useScrollGate): the drafts are one page and the Record the next, as on a watch. Scrolling at the
  // fold pushes the page with the Record peeking in; far enough in one go and it glides over, short of it and it
  // springs back. The same going back up from the Record's top.
  const firstScreen = useRef<HTMLDivElement>(null);
  const record = useRef<HTMLElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLButtonElement>(null);
  const [revealed, setRevealed] = useState(false);
  const fold = useScrollGate(
    scroller,
    firstScreen,
    record,
    () => setRevealed(true),
    () => setRevealed(false),
    (p, top, rest) => {
      if (arrow.current) arrow.current.style.opacity = p > 0 ? String(Math.max(0, 1 - p * 4)) : '';
      const d = dots.current;
      const el = scroller.current;
      if (!d || !el) return;
      // The Record's own scrolling: how much of it shows, and how far down it the page is.
      const span = el.scrollHeight - rest;
      const room = span - el.clientHeight;
      d.style.setProperty('--open', String(Math.round(p * 1000) / 1000));
      d.style.setProperty('--size', String(span > 0 ? Math.min(1, el.clientHeight / span) : 1));
      d.style.setProperty('--at', String(room > 0 ? Math.min(1, Math.max(0, (top - rest) / room)) : 0));
      d.dataset.page = p > 0.5 ? '2' : '1';
    },
  );

  // The next step, as the one primary button: carry on writing, else read what the latest draft changed, else write.
  const writing = working.at(-1);
  const step = writing
    ? { label: `Continue ${shortName(writing.name, project.name)}`, Icon: PenLine, go: () => onWrite(writing.baseId) }
    : lastRound && lastRound.unseen > 0
      ? { label: `Review ${name(lastRound.b)} · ${plural(lastRound.unseen, 'change')} to read`, Icon: ListChecks, go: () => onOpenPair(lastRound.a, lastRound.b) }
      : latest
        ? { label: `Write Draft ${formatCount(drafts.length + 1)}`, Icon: PenLine, go: () => onWrite(latest.id) }
        : null;

  if (!latest || !first) return null;
  const span = daysBetween(first, latest);

  return (
    <main className={flown ? 'ws-table flown' : 'ws-table'}>
      <div className="tb-scroll" ref={scroller}>
        <div className="tb-first" ref={firstScreen}>
          <header className="tb-head" ref={head}>
            <div className="tb-head-text">
              <h1 className="tb-title">
                <EditableName name={project.name} onRename={onRename} />
              </h1>
              <EditableDescription text={project.description ?? ''} onChange={onDescribe} />
            </div>
            <div className="tb-head-side">
              <p className="tb-facts">
                <span>{plural(drafts.length, 'draft')}</span>
                {span > 0 && <span>{plural(span, 'day')}</span>}
                {toReview > 0 && <span className="tb-facts-due">{plural(toReview, 'change')} unread</span>}
              </p>
              <div className="tb-actions">
                {drafts.length >= 3 && (
                  <button className="btn" onClick={onCombine} title="Two markups of the same draft, combined into the next one">
                    <GitMerge size={15} strokeWidth={1.7} aria-hidden="true" />
                    Combine Markups
                  </button>
                )}
                {step && (
                  <button className="btn primary" onClick={step.go}>
                    <step.Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                    {step.label}
                  </button>
                )}
              </div>
            </div>
          </header>

          <section
            className={['tb-row-wrap', more.start && 'more-start', more.end && 'more-end'].filter(Boolean).join(' ')}
            ref={wrap}
            aria-label="Every draft, oldest first"
            style={size ? ({ '--tb-h': `${size.h}px`, '--tb-gap': `${size.gap}px` } as CSSProperties) : { visibility: 'hidden' }}
          >
            <div className="tb-row" ref={row}>
              {drafts.map((d, i) => {
                const round = rounds[i - 1];
                return (
                  <Fragment key={d.id}>
                    {round && <Gap round={round} name={name} onOpenPair={onOpenPair} />}
                    <article className={d === latest ? 'tb-draft latest' : 'tb-draft'} style={{ '--i': i } as CSSProperties}>
                      <button
                        className="tb-page vt"
                        style={{ aspectRatio: String(d.layout.page.widthPt / d.layout.page.heightPt), '--vt': `d-${d.id}` } as CSSProperties}
                        onClick={() => onOpenDraft(d)}
                        aria-label={`Open ${d.name}`}
                      >
                        <PageSheet draft={d} />
                      </button>
                      <footer className="tb-caption">
                        <span className="tb-name">
                          <span className="tb-number">{formatCount(i + 1)}</span>
                          <span className="tb-name-text" title={d.name}>
                            {name(d)}
                          </span>
                          {d.side && <span className={`side-tag ${d.side}`}>{sideLabel(d.side)}</span>}
                        </span>
                        <span className="tb-date">{formatDay(d.date.iso)}</span>
                        {d.milestone && <span className="tb-milestone">{d.milestone}</span>}
                      </footer>
                    </article>
                  </Fragment>
                );
              })}

              {working.map((w) => {
                const base = drafts.find((d) => d.id === w.baseId);
                if (!base) return null;
                const redline = redlineOf(base.doc, wipDoc(w.paragraphs));
                return (
                  <Fragment key={`wip-${w.baseId}`}>
                    {SHOW_RIBBONS ? (
                      <div className="tb-gap wip">
                        {base === latest && <Ribbons bands={bandsOf(redline)} summaries={[]} onOpen={() => onWrite(w.baseId)} />}
                        <button className="tb-gap-stat" onClick={() => onWrite(w.baseId)}>
                          <span className="added">+{formatCount(redline.stats.wordsInserted)}</span>
                          <span className="removed">−{formatCount(redline.stats.wordsDeleted)}</span>
                          <span className="tb-gap-count">so far</span>
                        </button>
                      </div>
                    ) : (
                      <GapLine
                        className="wip"
                        added={redline.stats.wordsInserted}
                        removed={redline.stats.wordsDeleted}
                        from={name(base)}
                        to={shortName(w.name, project.name)}
                        detail="Being written: so far"
                        label={`Continue writing ${w.name}`}
                        onClick={() => onWrite(w.baseId)}
                      />
                    )}
                    <article className="tb-draft wip">
                      <button
                        className="tb-page"
                        style={{ aspectRatio: String(base.layout.page.widthPt / base.layout.page.heightPt) }}
                        onClick={() => onWrite(w.baseId)}
                        aria-label={`Continue writing ${w.name}`}
                      >
                        <PageSheet draft={{ ...base, name: w.name, doc: wipDoc(w.paragraphs) }} />
                        <span className="tb-wip-tag">
                          <PenLine size={13} strokeWidth={1.8} aria-hidden="true" />
                          Being written
                        </span>
                      </button>
                      <footer className="tb-caption">
                        <span className="tb-name">
                          <span className="tb-name-text" title={w.name}>
                            {shortName(w.name, project.name)}
                          </span>
                        </span>
                        <span className="tb-date">
                          From {name(base)} · saved {formatSaved(w.savedAt)}
                        </span>
                      </footer>
                    </article>
                  </Fragment>
                );
              })}

              {/* Where the next draft goes: a file dropped or chosen, or written here from the latest. */}
              <div className="tb-gap next" aria-hidden="true" />
              <article className="tb-draft next">
                <label
                  className={over ? 'tb-page tb-slot over' : 'tb-page tb-slot'}
                  style={{ aspectRatio: String(latest.layout.page.widthPt / latest.layout.page.heightPt) }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setOver(true);
                  }}
                  onDragLeave={() => setOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOver(false);
                    if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
                  }}
                >
                  <input
                    ref={picker}
                    type="file"
                    className="sr-only"
                    multiple
                    accept={DOCX}
                    aria-label="Add a draft from a Word file"
                    onChange={(e) => {
                      if (e.target.files?.length) onFiles([...e.target.files]);
                      e.target.value = '';
                    }}
                  />
                  <span className="tb-slot-cta">
                    <Upload size={24} strokeWidth={1.4} aria-hidden="true" />
                    <b>Drop the Next Draft</b>
                    <span>or click to choose a .docx</span>
                  </span>
                </label>
                <footer className="tb-caption tb-next-actions">
                  {working.length === 0 && (
                    <button className="btn small" onClick={() => onWrite(latest.id)}>
                      <PenLine size={13} strokeWidth={1.7} aria-hidden="true" />
                      Write It Here
                    </button>
                  )}
                  <button className="btn small ghost" onClick={onSample} title="A made-up next draft, to try things out">
                    <FlaskConical size={13} strokeWidth={1.7} aria-hidden="true" />
                    Sample
                  </button>
                </footer>
              </article>
            </div>
            {SHOW_RIBBONS && (
              <p className="tb-legend" ref={legend}>
                <span className="tb-key modify">Edited</span>
                <span className="tb-key insert">Added</span>
                <span className="tb-key delete">Removed</span>
                <span className="tb-key moved">Moved</span>
                <span className="tb-legend-note">A page’s edge is the whole draft, top to bottom. Each ribbon is one change: where it was, and where it went.</span>
              </p>
            )}
          </section>
          <button className="project-home-more tb-more" ref={arrow} onClick={fold.pass} aria-label="The Record: this project's history">
            <ArrowDown size={26} strokeWidth={1} aria-hidden="true" />
          </button>
        </div>

        <TheRecord ref={record} revealed={revealed} project={project} rounds={rounds} onOpenPair={onOpenPair} onSetDraft={onSetDraft} onRestore={onRestore} />
      </div>
      <PageDots ref={dots} onFirst={fold.back} onNext={fold.pass} labels={['The drafts', 'The Record']} />
    </main>
  );
}

/** What a row of pages takes besides the pages (px): its padding (28 + 8) and a caption under each page (12 + 52). */
const ROW_CHROME = 100;
/** The foot of the first screen, kept clear for the arrow that says the Record is below (px). */
const FOOT = 72;

const wipDocs = new WeakMap<Paragraph[], { paragraphs: Paragraph[] }>();
/** A draft in progress as a document, the same object each time (so its comparison is worked out once). */
function wipDoc(paragraphs: Paragraph[]) {
  let doc = wipDocs.get(paragraphs);
  if (!doc) wipDocs.set(paragraphs, (doc = { paragraphs }));
  return doc;
}

/** Between two drafts: the round's ribbons, and under them its figures, which open it (or, with the ribbons shelved, a
 *  dotted line whose card says the same). */
function Gap({
  round,
  name,
  onOpenPair,
}: {
  round: Round;
  name: (d: ProjectDraft) => string;
  onOpenPair: (a: ProjectDraft, b: ProjectDraft, block?: number) => void;
}) {
  const bands = useMemo(() => (SHOW_RIBBONS ? bandsOf(round.redline) : []), [round.redline]);
  const summaries = useMemo(() => (SHOW_RIBBONS ? summarizeChanges(round.redline) : []), [round.redline]);
  const { wordsInserted, wordsDeleted } = round.redline.stats;
  const total = changeCount(round.redline);
  const days = daysBetween(round.a, round.b);
  const when = days === 0 ? 'Same day' : `${plural(days, 'day')} later`;
  if (!SHOW_RIBBONS)
    return (
      <GapLine
        added={wordsInserted}
        removed={wordsDeleted}
        unseen={round.unseen}
        from={name(round.a)}
        to={name(round.b)}
        detail={total === 0 ? when : `${plural(total, 'change')} · ${when.toLowerCase()}`}
        label={`Compare ${name(round.b)} with ${name(round.a)}: ${total === 0 ? 'no changes' : `${plural(total, 'change')}, ${formatCount(wordsInserted)} words added, ${formatCount(wordsDeleted)} removed`}`}
        onClick={() => onOpenPair(round.a, round.b)}
      />
    );
  return (
    <div className="tb-gap">
      <Ribbons bands={bands} summaries={summaries} onOpen={(block) => onOpenPair(round.a, round.b, block)} />
      <button
        className="tb-gap-stat"
        onClick={() => onOpenPair(round.a, round.b)}
        title={`Compare ${name(round.b)} with ${name(round.a)}`}
      >
        {total === 0 ? (
          <span className="tb-gap-count">No changes</span>
        ) : (
          <>
            <span className="added">+{formatCount(wordsInserted)}</span>
            <span className="removed">−{formatCount(wordsDeleted)}</span>
            <span className="tb-gap-count">
              {plural(total, 'change')}
              {round.unseen > 0 && <i className="tb-gap-due" title={`${plural(round.unseen, 'change')} not read yet`} />}
            </span>
          </>
        )}
        <span className="tb-gap-days">{when}</span>
      </button>
    </div>
  );
}

/**
 * Between two pages, a dotted line across the gap at the middle of the pages. Pointed at, it darkens and the strip's
 * card (Strip.tsx GapTip) trails the pointer: the words added and removed, the two drafts, and a line of detail. The
 * whole gap, the pages' height, is the target; a click opens the round. A red dot over the line: changes still to read.
 */
function GapLine({
  added,
  removed,
  unseen = 0,
  from,
  to,
  detail,
  label,
  onClick,
  className,
}: {
  added: number;
  removed: number;
  unseen?: number;
  from: string;
  to: string;
  detail: string;
  label: string;
  onClick: () => void;
  className?: string;
}) {
  const [tip, setTip] = useState(false);
  const pointer = useRef({ x: 0, y: 0 });
  return (
    <div className={['tb-gap', className].filter(Boolean).join(' ')}>
      <button
        className="tb-gap-line"
        onClick={onClick}
        onPointerEnter={(e) => {
          pointer.current = { x: e.clientX, y: e.clientY };
          setTip(true);
        }}
        onPointerMove={(e) => (pointer.current = { x: e.clientX, y: e.clientY })}
        onPointerLeave={() => setTip(false)}
        aria-label={label}
      >
        {unseen > 0 && <i className="tb-gap-due" aria-label={`${plural(unseen, 'change')} not read yet`} />}
      </button>
      {tip && <GapTip pointer={pointer} added={added} removed={removed} unseen={unseen} from={from} to={to} detail={detail} />}
    </div>
  );
}

const VIEW_W = 100;
const VIEW_H = 1000;
/** The thinnest a band's end is drawn, in the view's units, so a one-word edit still shows. */
const MIN = 5;

function bandPath(b: Band): string {
  const grow = (a: number, z: number, point: boolean) => {
    if (point) return [a * VIEW_H, a * VIEW_H] as const;
    const thin = Math.max(0, MIN - (z - a) * VIEW_H) / 2;
    return [a * VIEW_H - thin, z * VIEW_H + thin] as const;
  };
  const [l0, l1] = grow(b.l0, b.l1, b.kind === 'insert');
  const [r0, r1] = grow(b.r0, b.r1, b.kind === 'delete');
  const m = VIEW_W / 2;
  return `M0,${l0} C${m},${l0} ${m},${r0} ${VIEW_W},${r0} L${VIEW_W},${r1} C${m},${r1} ${m},${l1} 0,${l1} Z`;
}

/** The ribbons of one round. Pointing at one says what it is; a click opens it. */
function Ribbons({ bands, summaries, onOpen }: { bands: Band[]; summaries: ChangeSummary[]; onOpen: (block: number) => void }) {
  const byBlock = useMemo(() => new Map(summaries.map((s) => [s.block, s])), [summaries]);
  return (
    <svg className="tb-ribbons" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none" role="group" aria-label="Changes of this round">
      {bands.map((b, i) => {
        const s = byBlock.get(b.block);
        const what = s ? `${s.clause ?? `Paragraph ${s.paragraph}`}: ${[s.removed && `“${s.removed}”`, s.added && `“${s.added}”`].filter(Boolean).join(' → ')}` : '';
        return (
          <path
            key={b.block}
            className={`tb-band ${b.kind}`}
            d={bandPath(b)}
            style={{ '--n': i } as CSSProperties}
            tabIndex={s ? 0 : undefined}
            role={s ? 'button' : undefined}
            aria-label={what || undefined}
            onClick={() => onOpen(b.block)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onOpen(b.block);
              }
            }}
          >
            {what && <title>{what}</title>}
          </path>
        );
      })}
    </svg>
  );
}

const RECORD: { id: Record_; label: string; hint: string }[] = [
  { id: 'clauses', label: 'Clauses in Play', hint: 'Changed in more than one round: where the negotiation is' },
  { id: 'reopened', label: 'Reopened Points', hint: 'Changes that undo an earlier round’s' },
  { id: 'search', label: 'Search Every Draft', hint: 'When some words came in or went out' },
  { id: 'wording', label: 'Who Wrote What', hint: 'Each clause, with the draft its wording is from' },
  { id: 'drafts', label: 'Drafts and Milestones', hint: 'Who sent each draft, and where the deal stood' },
];

/** The history tools under the row, one at a time. */
function TheRecord({
  ref,
  revealed,
  project,
  rounds,
  onOpenPair,
  onSetDraft,
  onRestore,
}: {
  ref: RefObject<HTMLElement | null>;
  /** The fold has been crossed to it: its parts rise in (and can again, once the page is back on the drafts). */
  revealed: boolean;
  project: Project;
  rounds: Round[];
  onOpenPair: (a: ProjectDraft, b: ProjectDraft, block?: number) => void;
  onSetDraft: (draftId: number, info: { side?: DraftSide | null; milestone?: string }) => void;
  onRestore: (paragraph: number, text: string) => void;
}) {
  const [view, setView] = useState<Record_>('clauses');
  const { drafts } = project;
  const docs = useMemo(() => drafts.map((d) => d.doc), [drafts]);
  const redlines = useMemo(() => rounds.map((r) => r.redline), [rounds]);
  const openRound = (round: number, block: number) => {
    const a = drafts[round];
    const b = drafts[round + 1];
    if (a && b) onOpenPair(a, b, block);
  };
  const clauses = useMemo(() => clausesInPlay(rounds), [rounds]);
  const history = { project, docs, redlines, onOpen: openRound };
  const empty: Partial<Record<Record_, string>> = {
    clauses: 'No clause has changed in more than one round yet.',
    reopened: 'Needs three drafts: a point is reopened when a later round undoes an earlier one.',
  };

  return (
    <section className={revealed ? 'tb-record revealed' : 'tb-record'} ref={ref} aria-label="The record">
      <header className="tb-record-head">
        <h2>The Record</h2>
        <div className="tb-record-tabs" role="tablist" aria-label="What to read from the history">
          {RECORD.map((r) => (
            <button key={r.id} role="tab" aria-selected={view === r.id} className="tb-tab" title={r.hint} onClick={() => setView(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
      </header>
      <div className="tb-record-body" key={view} data-empty={empty[view]}>
        {view === 'clauses' && clauses.length > 0 && (
          <section className="card details-card">
            <div className="card-head">
              <div>
                <h2>Clauses in Play</h2>
                <div className="card-sub">Changed in more than one round: where the negotiation is</div>
              </div>
            </div>
            <ul className="details-clauses">
              {clauses.map(({ clause, count, last }) => (
                <li key={clause}>
                  <span className="details-clause">{clause}</span>
                  <span className="details-meter" aria-hidden="true">
                    <span style={{ width: `${(count / rounds.length) * 100}%` }} />
                  </span>
                  <span className="details-count">
                    {count} of {rounds.length} rounds
                  </span>
                  <button className="icon-btn" onClick={() => onOpenPair(last.round.a, last.round.b, last.block)} aria-label={`Open ${clause} where it last changed`} title="Where it last changed">
                    <ArrowRight size={14} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {view === 'reopened' && <ReopenedPoints {...history} />}
        {view === 'search' && <SearchDrafts {...history} />}
        {view === 'wording' && <WhoWroteWhat {...history} onRestore={onRestore} />}
        {view === 'drafts' && <DraftSides project={project} onSetDraft={onSetDraft} />}
      </div>
    </section>
  );
}

/** Numbered clauses changed in two or more rounds, most often first, each with where it last changed. */
function clausesInPlay(rounds: Round[]) {
  const seen = new Map<string, { count: number; last: { round: Round; block: number } }>();
  for (const round of rounds) {
    const firsts = new Map<string, number>();
    for (const c of summarizeChanges(round.redline)) if (c.clause && !firsts.has(c.clause)) firsts.set(c.clause, c.block);
    for (const [clause, block] of firsts) seen.set(clause, { count: (seen.get(clause)?.count ?? 0) + 1, last: { round, block } });
  }
  return [...seen]
    .filter(([, v]) => v.count > 1)
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0], undefined, { numeric: true }))
    .slice(0, 8)
    .map(([clause, v]) => ({ clause, ...v }));
}

