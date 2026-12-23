// The Table: one project, every draft laid out in a row as a page, oldest on the left, and between each two the
// changes of that round drawn as ribbons from where they were in the earlier draft to where they are in the later
// one. A page's edge stands for the whole draft, top to bottom, so the ribbons show where in the document each round
// was fought, and how much. A page opens its draft on the Desk; a ribbon opens that change; the figures under a gap
// open the round. (The ribbons are shelved for now, behind SHOW_RIBBONS: a dotted line stands between the pages, its
// card saying what the round changed.) After the latest draft: the draft being written here (if any), then the place the next one goes,
// dropped in as a file or written from the latest. Past the fold under the row, the Record (Record.tsx): the history
// read as one page.
import { summarizeChanges, type ChangeSummary, type Paragraph } from '@redline/diff-core';
import { ArrowDown, FlaskConical, GitMerge, ListChecks, PenLine, Upload } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { changeCount, formatDay, formatSaved, sideLabel, type DraftInProgress, type Project, type ProjectDraft, type Run } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import { EditableName, typeOver } from '../ProjectHeader.tsx';
import { EditableDescription, PageDots } from '../ProjectHome.tsx';
import { shortName } from '../TimelinePage.tsx';
import { useTipPresence } from '../tipPresence.ts';
import { formatCount, plural, titleCase } from '../ui.tsx';
import { ease, useScrollGate } from '../useScrollGate.ts';
import { usePileFlight } from './Pile.tsx';
import type { OpenDraftAt } from '../HistoryTools.tsx';
import { DraftActions, type DraftActs } from './DraftActions.tsx';
import { useReach } from './reach.ts';
import { TheRecord, type RecordPlace } from './Record.tsx';
import { bandsOf, daysBetween, redlineOf, roundsOf, type Band, type Round } from './rounds.ts';
import { GapTip } from './GapTip.tsx';
import { followThumbs, noteRow } from './thumbBlur.ts';
import { appCurve, useFlown } from './zoom.ts';
import { isPhone } from '../../breakpoints.ts';
import { time } from '../../motion.ts';

const DOCX = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** The ribbons between the pages, their figures under them and the legend: shelved for now (owner's call, 2026-12-17),
 *  their code kept. In their place a dotted line, whose card says what the round changed. Set to true to bring them back. */
const SHOW_RIBBONS = false;

/** Where each project's row was scrolled to when it was left, so zooming back out of a draft finds it as it was. */
const rowAt = new Map<number, number>();
/** How each project's Record stood when the project was left, to go back to it with Esc. */
const recordAt = new Map<number, RecordPlace>();

/** How far the row must scroll for `el` to show whole, with a little room at the edge it comes in at (0 if it shows). */
function intoView(row: HTMLElement, el: Element): number {
  const box = el.getBoundingClientRect();
  const view = row.getBoundingClientRect();
  // On a phone the row is a carousel, one draft at a time in the middle: a draft is in view only when centred.
  if (isPhone()) return Math.round(box.left + box.width / 2 - (view.left + view.width / 2));
  const room = 48;
  return box.left < view.left + room ? box.left - view.left - room : box.right > view.right - room ? box.right - view.right + room : 0;
}

export function Table({
  project,
  from,
  back = false,
  runs,
  onOpenDraft,
  onOpenAt,
  onOpenPair,
  onWrite,
  onFiles,
  onSample,
  onCombine,
  onRename,
  onDescribe,
  onRestore,
  onLabel,
  acts,
}: {
  project: Project;
  /** The draft whose page is flying home to the row (zoomed out of it on the chooser or the Desk), if any. */
  from?: number | null;
  /** Come back to with Esc: on the Record, as it was, if that is where it was left. Any other way opens on the drafts. */
  back?: boolean;
  runs: Run[];
  /** A draft on the Desk: compared with the one before it, or read if it is the first. */
  onOpenDraft: (draft: ProjectDraft) => void;
  /** A draft in Compare (the first in Read), at one of its paragraphs: from a clause's wording on the Record. */
  onOpenAt: OpenDraftAt;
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
  onRestore: (paragraph: number, text: string) => void;
  /** Call a draft something else; undefined, its file's name again. */
  onLabel: (draftId: number, label: string | undefined) => void;
  /** The "…" on each draft's page. */
  acts: DraftActs;
}) {
  const { drafts } = project;
  /** The draft whose name is being typed over, from its page's menu. */
  const [renaming, setRenaming] = useState<number | null>(null);
  const rounds = useMemo(() => roundsOf(project, runs), [project, runs]);
  const name = (d: ProjectDraft) => d.label ?? shortName(d.name, project.name);
  const latest = drafts.at(-1);
  const first = drafts[0];
  const lastRound = rounds.at(-1);
  const working = project.inProgress ?? [];
  const toReview = rounds.reduce((n, r) => n + r.unseen, 0);
  const picker = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const flown = useFlown();
  // Written to as the Record is used (it draws nothing itself), and read only when the Table comes up.
  const [place] = useState((): RecordPlace => {
    const left = back ? recordAt.get(project.id) : undefined;
    return left?.on ? left : { on: false, past: 0, view: 'all', query: '', table: '', all: false, open: null };
  });
  useEffect(() => void recordAt.set(project.id, place), [project.id, place]);

  // The row fits the window when it can: the pages take the height that lets every draft show at once, between a
  // floor (below which the row scrolls sideways instead, coming to rest at its latest end) and what the window's height allows.
  const wrap = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLElement>(null);
  const legend = useRef<HTMLParagraphElement>(null);
  // side: on a phone, the room either side of the draft in the middle (phone.css centres the first and last with it).
  const [size, setSize] = useState<{ h: number; gap: number; side?: number } | null>(null);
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
      // A phone: one draft at a time, in the middle, about three quarters of the screen wide (less if the screen is
      // short), and the drafts either side showing a tenth of the screen at its edges (phone.css).
      if (isPhone()) {
        const widest = Math.max(...ratios);
        const h = Math.round(Math.min(tallest, (w * 0.74) / widest));
        const side = Math.max(0, Math.round((w - h * widest) / 2));
        const peek = Math.max(12, side - Math.round(w * 0.1));
        setSize((s) => (s && s.h === h && s.gap === peek && s.side === side ? s : { h, gap: peek, side }));
        return;
      }
      const room = w - 2 * clamp(24, w * 0.05, 72) - (ratios.length - 2) * gap - clamp(36, w * 0.04, 64);
      const h = Math.round(clamp(Math.min(tallest, 250), room / ratios.reduce((n, r) => n + r, 0), tallest));
      setSize((s) => (s && s.h === h && s.gap === gap && s.side === undefined ? s : { h, gap }));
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
  // The row opens at its latest end, and as a project opens it is seen going there: it starts at the first draft and
  // scrolls along as the pages spread into it (owner, 2026-12-23). Zoomed back out of a draft, it is where it was left. If the draft's page isn't on show
  // there (another draft was stepped to in the chooser, say), the row scrolls as the page flies home, on the flight's
  // own time and curve (the app curve, from the chooser), so the page comes to rest at the end of the row it was coming in from rather than flying off
  // past it. (The flying page follows its place on the row as it moves: a view transition's pages end where their
  // element is, frame by frame.)
  const [home] = useState(from ?? null);
  useLayoutEffect(() => {
    const r = row.current;
    if (!size || !r) return;
    const kept = home === null ? undefined : rowAt.get(project.id);
    // Instant: the design system scrolls smoothly everywhere, which would turn each of these into a glide of its own.
    const to = (left: number) => r.scrollTo({ left, behavior: 'instant' });
    // On a phone the latest draft is the one in the middle, not the slot for the next one at the row's end.
    const latestPage = isPhone() ? r.querySelector('.tb-draft.latest') : null;
    const latestEnd = () => (latestPage ? r.scrollLeft + intoView(r, latestPage) : r.scrollWidth - r.clientWidth);
    to(kept ?? latestEnd());
    // Not on the Record, whose pages fly to the pile.
    const opens = flown && home === null && !place.on;
    const end = r.scrollLeft;
    if (opens) to(0);
    const page = home === null ? null : r.querySelector(`.tb-draft[data-draft="${home}"]`);
    // On the Record the page flies to the pile instead: the row stays as it was left.
    const by = opens ? end : page && !place.on ? intoView(r, page) : 0;
    if (!by) return;
    const start = r.scrollLeft;
    if (!flown) return to(start + by);
    // The phone's carousel snaps every scroll to a draft (phone.css), which would turn each frame of this into a jump:
    // it lets go for the glide, which ends on a draft anyway.
    r.style.scrollSnapType = 'none';
    // Let go of it the moment the reader takes the row themselves.
    let raf = 0;
    const stop = () => {
      r.style.scrollSnapType = '';
      cancelAnimationFrame(raf);
      r.removeEventListener('wheel', stop);
      r.removeEventListener('pointerdown', stop);
    };
    r.addEventListener('wheel', stop, { passive: true });
    r.addEventListener('pointerdown', stop);
    noteRow(r, start);
    let t0 = 0;
    let duration = 0;
    let curve = ease;
    const step = (now: number) => {
      // Timed from the flight's first frame: by then zoom.ts has said which kind of zoom it is.
      if (!t0) {
        t0 = now;
        const marks = document.documentElement.classList;
        duration = marks.contains('ws-zoom-quick') ? time('--t-page') : time('--t-flight');
        if (marks.contains('ws-zoom-app')) curve = appCurve;
      }
      const t = duration > 0 ? Math.min(1, (now - t0) / duration) : 1;
      // The row can be fitted again as it opens, a little smaller: it goes to where its end is now.
      const left = start + (opens ? latestEnd() - start : by) * curve(t);
      to(left);
      noteRow(r, left);
      if (t < 1) raf = requestAnimationFrame(step);
      else stop();
    };
    raf = requestAnimationFrame(step);
    return stop;
  }, [size === null]); // eslint-disable-line react-hooks/exhaustive-deps
  // Where the row is, kept for coming back to it (as it scrolls: by the time the Table goes, it may have been reset).
  useEffect(() => {
    const r = row.current;
    if (!r || !size) return;
    const keep = () => rowAt.set(project.id, r.scrollLeft);
    r.addEventListener('scroll', keep, { passive: true });
    return () => r.removeEventListener('scroll', keep);
  }, [project.id, size === null]); // eslint-disable-line react-hooks/exhaustive-deps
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
  const [revealed, setRevealed] = useState(place.on);
  // Until the page goes back up to the drafts.
  const [resumed, setResumed] = useState(place.on);
  // As the fold goes over, the row's pages leave for the pile beside the Record, and come back when it goes back
  // (Pile.tsx). The reveal is the rest of the Record's; the pile takes it on only as it leaves, until its pages fly.
  const recordName = useRef<HTMLHeadingElement>(null);
  const recordMain = useRef<HTMLDivElement>(null);
  const pile = useRef<HTMLDivElement>(null);
  const pages = usePileFlight(row, pile, scroller);
  useReach(record, pile, scroller, revealed);
  const revealedRef = useRef(revealed);
  revealedRef.current = revealed;
  const fold = useScrollGate(
    scroller,
    firstScreen,
    record,
    () => {
      place.on = true;
      setRevealed(true);
    },
    () => {
      place.on = false;
      setRevealed(false);
      setResumed(false);
    },
    (p, top, rest, look, aim) => {
      if (p === 1) place.past = top - rest;
      pages.follow(p, look, aim);
      if (arrow.current) arrow.current.style.opacity = p > 0 ? String(Math.max(0, 1 - p * 4)) : '';
      const d = dots.current;
      const el = scroller.current;
      if (!d || !el) return;
      // The Record's own scrolling: how much of it shows, and how far down it the page is.
      const long = el.scrollHeight - rest;
      const room = long - el.clientHeight;
      d.style.setProperty('--open', String(Math.round(p * 1000) / 1000));
      d.style.setProperty('--size', String(long > 0 ? Math.min(1, el.clientHeight / long) : 1));
      d.style.setProperty('--at', String(room > 0 ? Math.min(1, Math.max(0, (top - rest) / room)) : 0));
      d.dataset.page = p > 0.5 ? '2' : '1';
    },
    [recordName, recordMain],
    pages.fly,
  );
  const foldRef = useRef(fold);
  foldRef.current = fold;
  // Come back to on the Record: there at once, the pages in the pile, before the view is drawn (once the row has its
  // size, which says where the Record is). After the fold's own effect, which has to be up.
  useEffect(() => {
    if (!size || !place.on) return;
    pages.settle();
    foldRef.current.land(place.past);
  }, [size === null]); // eslint-disable-line react-hooks/exhaustive-deps

  // The keys. ← and → step along the pages (Home and End to the first and the latest), the first press landing on the
  // latest, where the row opens; the page stepped to is focused, so Enter opens it as a click would. A page reached
  // this way looks pointed at, not ringed (`data-keyed`, until the pointer moves or Tab is
  // pressed). ↓ crosses the fold to the Record and ↑ comes back up to the drafts, as the dots do. (Esc, back to the
  // projects, is App's.) None of them while typing in the name or the description, or in a menu.
  useEffect(() => {
    const unkey = () => wrap.current?.removeAttribute('data-keyed');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') unkey();
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const t = e.target;
      if (t instanceof HTMLElement && t.closest('input, textarea, select, [role="listbox"], [role="menu"], [contenteditable]:not([contenteditable="false"])')) return;
      const onRecord = revealedRef.current;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (onRecord !== (e.key === 'ArrowUp')) return;
        e.preventDefault();
        // A page stepped to stays behind with the drafts: Enter on the Record shouldn't open it.
        if (!onRecord && row.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
        if (onRecord) foldRef.current.back();
        else foldRef.current.pass();
        return;
      }
      if (onRecord || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const r = row.current;
      if (!r) return;
      const pages = [...r.querySelectorAll<HTMLButtonElement>('button.tb-page')];
      const at = pages.indexOf(document.activeElement as HTMLButtonElement);
      const start = drafts.length - 1;
      const to =
        e.key === 'Home' ? 0
        : e.key === 'End' ? start
        : at < 0 ? start
        : Math.max(0, Math.min(pages.length - 1, at + (e.key === 'ArrowLeft' ? -1 : 1)));
      const page = pages[to];
      if (!page) return;
      e.preventDefault();
      wrap.current?.setAttribute('data-keyed', '');
      page.focus({ preventScroll: true });
      // Into view along the row, with a little room either side; the screen itself stays put (the fold is the gate's).
      const by = intoView(r, page.closest('.tb-draft') ?? page);
      if (!by) return;
      r.scrollBy({ left: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      followThumbs(r, 800, true);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', unkey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', unkey);
    };
  }, [drafts.length]);

  // A finger leaves no pointer resting on a page, so a page tapped shouldn't stay lifted as if pointed at
  // (`data-touch`, phone.css). Kept by the input last used rather than by `(hover: none)`: Windows laptops with a
  // touch screen (and the desktop app's browser pane) report that with a mouse in hand, which took hover's lift away.
  useEffect(() => {
    const note = (e: PointerEvent) => {
      if (e.pointerType === 'touch') wrap.current?.setAttribute('data-touch', '');
      else wrap.current?.removeAttribute('data-touch');
    };
    window.addEventListener('pointerdown', note);
    window.addEventListener('pointermove', note);
    return () => {
      window.removeEventListener('pointerdown', note);
      window.removeEventListener('pointermove', note);
    };
  }, []);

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
    <main className={['ws-table', flown && 'flown', flown && home === null && 'opened'].filter(Boolean).join(' ')}>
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
            style={size ? ({ '--tb-h': `${size.h}px`, '--tb-gap': `${size.gap}px`, ...(size.side !== undefined && { '--tb-side': `${size.side}px` }) } as CSSProperties) : { visibility: 'hidden' }}
          >
            <div className="tb-row" ref={row}>
              {drafts.map((d, i) => {
                const round = rounds[i - 1];
                return (
                  <Fragment key={d.id}>
                    {round && <Gap round={round} name={name} onOpenPair={onOpenPair} />}
                    <article className={d === latest ? 'tb-draft latest' : 'tb-draft'} data-draft={d.id} style={{ '--i': i } as CSSProperties}>
                      <button
                        className={revealed ? 'tb-page' : 'tb-page vt'}
                        style={{ aspectRatio: String(d.layout.page.widthPt / d.layout.page.heightPt), '--vt': `d-${d.id}` } as CSSProperties}
                        onClick={() => onOpenDraft(d)}
                        aria-label={`Open ${d.name}`}
                      >
                        <PageSheet draft={d} />
                      </button>
                      {/* Over the page rather than in it (a button can't hold another), lifting with it. */}
                      <div className="tb-over">
                        <DraftActions {...acts} draftId={d.id} name={name(d)} writing={working.some((w) => w.baseId === d.id)} onRename={() => setRenaming(d.id)} />
                      </div>
                      <footer className="tb-caption">
                        <div className="tb-label">
                          <span className="tb-name">
                            <span className="tb-number">{formatCount(i + 1)}</span>
                            {renaming === d.id ? (
                              <DraftName
                                name={name(d)}
                                own={titleCase(shortName(d.name, project.name))}
                                onLabel={(label) => onLabel(d.id, label)}
                                onDone={() => setRenaming(null)}
                              />
                            ) : (
                              <span className="tb-name-text" title={d.name}>
                                {name(d)}
                              </span>
                            )}
                            {d.side && <span className={`side-tag ${d.side}`}>{sideLabel(d.side)}</span>}
                          </span>
                          <span className="tb-date">{formatDay(d.date.iso)}</span>
                          {d.milestone && <span className="tb-milestone">{d.milestone}</span>}
                        </div>
                      </footer>
                    </article>
                  </Fragment>
                );
              })}

              {working.map((w, k) => {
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
                        to={shortName(w.name, project.name)}
                        detail="Being written: so far"
                        label={`Continue writing ${w.name}`}
                        onClick={() => onWrite(w.baseId)}
                      />
                    )}
                    <article className="tb-draft wip" style={{ '--i': drafts.length, '--k': k, '--last': working.length } as CSSProperties}>
                      <button
                        className="tb-page"
                        style={{ aspectRatio: String(base.layout.page.widthPt / base.layout.page.heightPt) }}
                        onClick={() => onWrite(w.baseId)}
                        aria-label={`Continue writing ${w.name}`}
                      >
                        <PageSheet draft={wipDraft(base, w)} />
                        <span className="tb-wip-tag">
                          <PenLine size={13} strokeWidth={1.8} aria-hidden="true" />
                          Being written
                        </span>
                      </button>
                      <footer className="tb-caption">
                        <div className="tb-label">
                          <span className="tb-name">
                            <span className="tb-name-text" title={w.name}>
                              {shortName(w.name, project.name)}
                            </span>
                          </span>
                          <span className="tb-date">
                            From {name(base)} · saved {formatSaved(w.savedAt)}
                          </span>
                        </div>
                      </footer>
                    </article>
                  </Fragment>
                );
              })}

              {/* Where the next draft goes: a file dropped or chosen, or written here from the latest. */}
              <div className="tb-gap next" aria-hidden="true" />
              <article className="tb-draft next" style={{ '--i': drafts.length, '--k': working.length, '--last': working.length } as CSSProperties}>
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

        <TheRecord
          ref={record}
          parts={{ name: recordName, main: recordMain, pile }}
          revealed={revealed}
          resumed={resumed}
          place={place}
          project={project}
          runs={runs}
          rounds={rounds}
          onRename={onRename}
          onOpenAt={onOpenAt}
          onOpenPair={onOpenPair}
          onRestore={onRestore}
        />
      </div>
      <PageDots ref={dots} onFirst={fold.back} onNext={fold.pass} labels={['The drafts', 'The Record']} />
    </main>
  );
}

/** What a row of pages takes besides the pages (px): its padding (28 + 8) and a caption under each page (12 + 52). */
const ROW_CHROME = 100;
/** The foot of the first screen, kept clear for the arrow that says the Record is below (px). */
const FOOT = 72;

/** A draft's name under its page while it is typed over (Rename, in its page's menu): all of it selected to start with.
 *  Enter or leaving it saves, Escape doesn't; emptied, it goes by its file's name again. */
function DraftName({ name, own, onLabel, onDone }: { name: string; own: string; onLabel: (label: string | undefined) => void; onDone: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const field = ref.current?.querySelector<HTMLElement>('.project-name');
    if (field) typeOver(field);
  }, []);
  return (
    <span
      className="tb-name-text renaming"
      ref={ref}
      onBlur={onDone}
      // Escape is this field's, not App's way back.
      onKeyDown={(e) => e.stopPropagation()}
    >
      <EditableName name={name} label="Draft name" fallback={own} onRename={(v) => onLabel(v === own ? undefined : v)} />
    </span>
  );
}

const wipDocs = new WeakMap<Paragraph[], { paragraphs: Paragraph[] }>();
/** A draft in progress as a document, the same object each time (so its comparison is worked out once). */
function wipDoc(paragraphs: Paragraph[]) {
  let doc = wipDocs.get(paragraphs);
  if (!doc) wipDocs.set(paragraphs, (doc = { paragraphs }));
  return doc;
}

const wipDrafts = new WeakMap<DraftInProgress, ProjectDraft>();
/** A draft in progress as its page shows it, the same object each time (so its page is drawn once). */
function wipDraft(base: ProjectDraft, w: DraftInProgress): ProjectDraft {
  const known = wipDrafts.get(w);
  if (known && known.layout === base.layout) return known;
  const draft = { ...base, name: w.name, doc: wipDoc(w.paragraphs) };
  wipDrafts.set(w, draft);
  return draft;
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
  const when = days === 0 ? 'Same day' : days < 0 ? 'Dated earlier' : `${plural(days, 'day')} later`;
  if (!SHOW_RIBBONS)
    return (
      <GapLine
        added={wordsInserted}
        removed={wordsDeleted}
        unseen={round.unseen}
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
 * Between two pages, a dotted line across the gap at the middle of the pages. Pointed at, it darkens and its
 * card (GapTip.tsx) trails the pointer: the words added and removed, the draft it led to, and a line of detail. The
 * whole gap, the pages' height, is the target; a click opens the round. A red dot over the line: changes still to read.
 */
function GapLine({
  added,
  removed,
  unseen = 0,
  to,
  detail,
  label,
  onClick,
  className,
}: {
  added: number;
  removed: number;
  unseen?: number;
  to: string;
  detail: string;
  label: string;
  onClick: () => void;
  className?: string;
}) {
  const [tip, setTip] = useState(false);
  const tipShow = useTipPresence(tip || null);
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
      {tipShow.shown && <GapTip leaving={tipShow.leaving} pointer={pointer} added={added} removed={removed} unseen={unseen} to={to} detail={detail} />}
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


