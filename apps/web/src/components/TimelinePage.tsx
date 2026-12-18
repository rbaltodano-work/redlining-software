// A project's drafts on one line, left to right by date, each a dot with its name (and, in full, its date) under it.
// Dates come from the drafts themselves where they can (model.ts DraftDate) and are corrected in the opened draft
// (and, in full, under the dot); a corrected date moves its dot. Pointing at a dot shows the draft's first page above it (as Easement
// Map previews a scan); clicking it opens the whole draft. The line between dots is only drawn: it doesn't respond to
// the pointer. On a project's Home the same line carries the
// latest draft's page standing on the line above its dot (`latest`), the draft the project has got to. After the latest
// draft, joined by a dotted line, comes the next one: the drafts in progress (saved in the editor, not finished), or
// else a New Draft dot to add one.
import { compareDocuments, type Redline } from '@redline/diff-core';
import { FilePlus, Flag, Pencil, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { changeCount, dayNumber, formatDay, formatSaved, type DraftDate, type DraftInProgress, type Project, type ProjectDraft, type Run } from '../model.ts';
import { PageSheet } from './DraftPage.tsx';
import { DocPane, type DocItem } from './Pages.tsx';
import { Styled } from './RedlineView.tsx';
import { useTipPresence } from './tipPresence.ts';
import { formatCount, plural } from './ui.tsx';

/** A dot's size (CSS --dot). Dots sit by date; two closer than this plus 8px (drafts of the same day) are pushed
 * apart just enough that both rings show. */
const DOT = 14;
const MIN_GAP = DOT + 8;
/** How wide a label is (CSS .timeline-label): labels closer than this alternate below and above the line. */
const LABEL_W = 156;
const COMPACT_LABEL_W = 96;
/** Space kept at each end of the line, so the end labels fit. */
const END = 96;
/** With the latest draft's page above the last dot: room at the right for the actions that come out of its side. */
const END_WITH_LATEST = 280;
/** From the latest draft's dot to the New Draft dot after it. */
const NEXT_GAP = 168;
/** From the latest draft's dot to the New Draft dot on a compact timeline. */
const COMPACT_NEXT_GAP = 160;
/** Space kept at each end of a compact line: half a label, so the end labels stay centred under their dots. */
const COMPACT_END = COMPACT_LABEL_W / 2;

const SOURCE: Record<DraftDate['source'], string> = {
  document: 'From the document',
  saved: 'Word’s saved date',
  file: 'File date',
  edited: 'Set by you',
  written: 'Written here',
};

export function TimelinePage({
  project,
  runs,
  onOpenPair,
  onSetDate,
  latest,
  onNewDraft,
  onContinue,
  draws = true,
  play = true,
  compact = false,
  onPick,
  picked = [],
  onPeek,
  pointed = null,
}: {
  project: Project;
  runs: Run[];
  onOpenPair: (original: ProjectDraft, revised: ProjectDraft) => void;
  onSetDate: (draftId: number, iso: string) => void;
  /** Shown above the last dot, in place of its peek (the Home tab's preview of the latest draft). */
  latest?: ReactNode;
  /** A dot after the latest draft, joined by a dotted line, for the next draft: adding one. */
  onNewDraft?: () => void;
  /** Given, the project's drafts in progress take the New Draft dot's place (one dot each), and clicking one goes
   * back to writing it (by the draft it was started from). */
  onContinue?: (baseId: number) => void;
  /** The line draws in from left to right as it appears, each dot coming up on it as the line reaches it. */
  draws?: boolean;
  /** Whether the timeline is in view: each time this turns true the line draws in again (the Home tab's details,
   * which are built ahead and hidden until reached). */
  play?: boolean;
  /** Only each draft's name under its dot; the rest (changes, date, where the date came from) in a card that follows
   * the pointer while it's over the draft. */
  compact?: boolean;
  /** Clicking a dot picks the draft (the Compare page's Compare Existing) instead of opening it. */
  onPick?: (draft: ProjectDraft) => void;
  /** The drafts picked, marked on their dots. */
  picked?: number[];
  /** The draft whose dot is pointed at or focused, or null: so a page around the timeline can follow it. */
  onPeek?: (draft: ProjectDraft | null) => void;
  /** A draft pointed at from outside the timeline (a menu of the drafts): its dot shows as if the pointer were on it,
   * with its page peeking above and its card beside it. */
  pointed?: number | null;
}) {
  const { drafts } = project;

  // How wide the line can be; it scrolls sideways when the drafts need more room than that.
  const trackRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const nextGap = compact ? COMPACT_NEXT_GAP : NEXT_GAP;
  const endPad = compact ? COMPACT_END : END;
  // After the latest draft: the drafts in progress, or the New Draft dot.
  const working: DraftInProgress[] = onContinue ? (project.inProgress ?? []) : [];
  const nexts = working.length || !onNewDraft ? working.length : 1;
  const endRight = (latest ? END_WITH_LATEST : endPad) + nexts * nextGap;
  const xs = useMemo(
    () => place(drafts.map((d) => dayNumber(d.date.iso)), width, endRight, MIN_GAP, endPad),
    [drafts, width, endRight, endPad],
  );
  const lineWidth = Math.max(width, (xs.at(-1) ?? 0) + endRight);
  const first = xs[0] ?? 0;
  const lastX = xs.at(-1) ?? 0;
  const nextXs = Array.from({ length: nexts }, (_, i) => lastX + (i + 1) * nextGap);
  const end = nextXs.at(-1) ?? lastX;
  // Which side of the line each label goes (the next drafts' last): below, unless it would run into the label before
  // it there; then above. The latest draft's stays below when its page stands above the dot.
  const sides = useMemo(
    () => labelSides([...xs, ...nextXs], compact ? COMPACT_LABEL_W : LABEL_W, latest ? xs.length - 1 : -1),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [xs, nexts, nextGap, compact, latest],
  );
  // Each time the timeline comes into view the rail is drawn afresh, so the line draws in again.
  const [round, setRound] = useState(0);
  const wasPlaying = useRef(play);
  useEffect(() => {
    if (play && !wasPlaying.current) setRound((r) => r + 1);
    wasPlaying.current = play;
  }, [play]);
  // When the line, drawing in on the system's curve, reaches x: each dot comes up then.
  const reach = (x: number) => ({ '--reach': end > first ? reachTime((x - first) / (end - first)) : 0 }) as CSSProperties;

  // Each stretch of line: the two drafts, their changes, and the comparison if it has been opened.
  const redlines = useRef(new Map<string, Redline>());
  const segments = drafts.slice(1).map((b, i) => {
    const a = drafts[i]!;
    const run = runs.find((r) => r.originalId === a.id && r.revisedId === b.id);
    const key = `${a.id}:${b.id}`;
    let redline = run?.redline ?? redlines.current.get(key);
    if (!redline) {
      redline = compareDocuments(a.doc, b.doc);
      redlines.current.set(key, redline);
    }
    return { a, b, run, redline, total: changeCount(redline), from: xs[i]!, to: xs[i + 1]! };
  });
  // Each draft's comparison with the one before it, by the later draft.
  const into = new Map(segments.map((s) => [s.b.id, s]));

  const [peek, setPeek] = useState<{ draft: ProjectDraft; x: number; y: number } | null>(null);
  const [tip, setTip] = useState<{ draft: ProjectDraft; x: number; y: number } | null>(null);
  const tipHide = useRef(0);
  const tipShow = useTipPresence(tip);
  useEffect(() => () => window.clearTimeout(tipHide.current), []);
  const [open, setOpen] = useState<ProjectDraft | null>(null);

  // Pointed at from outside: the dot's peek and card, placed as if the pointer were on the dot; put away when the
  // pointing ends.
  const fromOutside = useRef(false);
  useEffect(() => {
    const d = pointed === null ? undefined : drafts.find((x) => x.id === pointed);
    const dot = d && trackRef.current?.querySelector<HTMLElement>(`.timeline-stop[data-draft="${d.id}"] .timeline-dot`);
    if (!d || !dot) {
      if (fromOutside.current) {
        fromOutside.current = false;
        setPeek(null);
        tipHide.current = window.setTimeout(() => setTip(null), 160);
      }
      return;
    }
    fromOutside.current = true;
    window.clearTimeout(tipHide.current);
    const r = dot.getBoundingClientRect();
    if (!(drafts.indexOf(d) === drafts.length - 1 && latest)) setPeek({ draft: d, x: r.left + r.width / 2, y: r.top });
    if (compact) setTip({ draft: d, x: r.left + r.width / 2, y: r.top + r.height / 2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointed]);

  return (
    <div className={['timeline', latest && 'with-latest', draws && 'draws', compact && 'compact'].filter(Boolean).join(' ')}>
      <div className="timeline-track" ref={trackRef}>
        {width > 0 && (
          <div className="timeline-rail" key={round} style={{ width: lineWidth }}>
            {/* The line, and the dotted stretch to the next draft: one piece, so they draw in together. */}
            <div className="timeline-lines" style={{ left: first, width: end - first }} aria-hidden="true">
              <div className="timeline-line" style={{ left: 0, width: lastX - first }} />
              {nexts > 0 && <div className="timeline-line next" style={{ left: lastX - first, width: end - lastX }} />}
            </div>


            {drafts.map((d, i) => {
              const last = i === drafts.length - 1;
              const peeks = !(last && latest);
              return (
                <div
                  key={d.id}
                  data-draft={d.id}
                  className={
                    (sides[i] === 'above' ? 'timeline-stop above' : 'timeline-stop') + (picked.includes(d.id) ? ' picked' : '') + (pointed === d.id ? ' pointed' : '')
                  }
                  style={{ left: xs[i], ...reach(xs[i]!) }}
                  onPointerMove={
                    compact
                      ? (e) => {
                          window.clearTimeout(tipHide.current);
                          setTip({ draft: d, x: e.clientX, y: e.clientY });
                        }
                      : undefined
                  }
                  // Put away a moment later, so moving on to the next draft keeps the card and counts it over.
                  onPointerLeave={compact ? () => (tipHide.current = window.setTimeout(() => setTip(null), 160)) : undefined}
                >
                  {last && latest && <div className="timeline-latest">{latest}</div>}
                  <button
                    className={last ? 'timeline-dot latest' : 'timeline-dot'}
                    aria-label={`${d.name}, ${formatDay(d.date.iso)}: ${onPick ? 'compare this draft' : 'open the draft'}`}
                    aria-pressed={onPick ? picked.includes(d.id) : undefined}
                    onPointerEnter={(e) => {
                      onPeek?.(d);
                      if (!peeks) return;
                      const r = e.currentTarget.getBoundingClientRect();
                      setPeek({ draft: d, x: r.left + r.width / 2, y: r.top });
                    }}
                    onPointerLeave={() => {
                      onPeek?.(null);
                      setPeek(null);
                    }}
                    onFocus={(e) => {
                      onPeek?.(d);
                      if (!peeks) return;
                      const r = e.currentTarget.getBoundingClientRect();
                      setPeek({ draft: d, x: r.left + r.width / 2, y: r.top });
                    }}
                    onBlur={() => {
                      onPeek?.(null);
                      setPeek(null);
                    }}
                    onClick={() => {
                      // Picked before the pointing ends, so the page around can tell a pick from leaving the dot.
                      if (onPick) onPick(d);
                      else setOpen(d);
                      onPeek?.(null);
                      setPeek(null);
                    }}
                  >
                    {/* A bigger target than the dot itself (CSS .timeline-hit). */}
                    <span className="timeline-hit" aria-hidden="true" />
                    {last && (
                      // The latest draft's ring: dashes with round ends (a CSS dashed border can't round them).
                      <svg className="timeline-ring" viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="10.5" pathLength={100} />
                      </svg>
                    )}
                  </button>
                  <div className="timeline-label">
                    <span className="timeline-name" title={d.name}>
                      {shortName(d.name, project.name)}
                    </span>
                    {d.milestone && (
                      <span className="timeline-milestone" title={d.milestone}>
                        <Flag size={11} strokeWidth={1.9} aria-hidden="true" />
                        {d.milestone}
                      </span>
                    )}
                    {!compact && (
                      <>
                        <DiffStat segment={into.get(d.id)} onOpen={(s) => onOpenPair(s.a, s.b)} />
                        <DateField date={d.date} onChange={(iso) => onSetDate(d.id, iso)} />
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {working.map((w, i) => {
              const x = nextXs[i]!;
              return (
                <div
                  key={`working-${w.baseId}`}
                  className={sides[xs.length + i] === 'above' ? 'timeline-stop next working above' : 'timeline-stop next working'}
                  style={{ left: x, ...reach(x) }}
                >
                  <button className="timeline-new" onClick={() => onContinue?.(w.baseId)} aria-label={`${w.name}, in progress: go on writing it`}>
                    <span className="timeline-dot next working" aria-hidden="true">
                      <svg className="timeline-ring" viewBox="0 0 24 24">
                        <circle cx="12" cy="12" r="10.5" pathLength={100} />
                      </svg>
                    </span>
                    <span className="timeline-label">
                      <span className="timeline-name timeline-new-name" title={w.name}>
                        <Pencil size={13} strokeWidth={1.7} aria-hidden="true" />
                        {shortName(w.name, project.name)}
                      </span>
                      <span className="timeline-working-note">{compact ? 'In progress' : `In progress · saved ${formatSaved(w.savedAt)}`}</span>
                    </span>
                  </button>
                </div>
              );
            })}

            {onNewDraft && nexts > 0 && working.length === 0 && (
              <div className={(sides.at(-1) === 'above' ? 'timeline-stop next above' : 'timeline-stop next')} style={{ left: nextXs[0], ...reach(nextXs[0]!) }}>
                <button className="timeline-new" onClick={onNewDraft}>
                  <span className="timeline-dot next" aria-hidden="true">
                    <svg className="timeline-ring" viewBox="0 0 24 24">
                      <circle cx="12" cy="12" r="10.5" pathLength={100} />
                    </svg>
                  </span>
                  <span className="timeline-label">
                    <span className="timeline-name timeline-new-name">
                      <FilePlus size={14} strokeWidth={1.7} aria-hidden="true" />
                      New Draft
                    </span>
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {peek && <Peek draft={peek.draft} x={peek.x} y={peek.y} />}
      {tipShow.shown && (
        <Tip draft={tipShow.shown.draft} segment={into.get(tipShow.shown.draft.id)} x={tipShow.shown.x} y={tipShow.shown.y} leaving={tipShow.leaving} />
      )}
      {open && (
        <DraftViewer
          draft={drafts.find((d) => d.id === open.id) ?? open}
          onSetDate={(iso) => onSetDate(open.id, iso)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

/** A draft's name without the project's name in front: "Equipment lease – draft 2" in Equipment lease is "Draft 2". */
export function shortName(name: string, project: string): string {
  if (!project || !name.toLowerCase().startsWith(project.toLowerCase())) return name;
  const rest = name.slice(project.length).replace(/^[\s_–—-]+/, '');
  return rest ? rest[0]!.toUpperCase() + rest.slice(1) : name;
}

/**
 * The time (0 to 1) at which a line drawing in on the system's curve, cubic-bezier(0.55, 0, 0.17, 1), has reached
 * `p` (0 to 1) of its length: so a dot can come up just as the line gets to it.
 */
function reachTime(p: number): number {
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  // The curve's parameter where its progress is p, then the time at that parameter.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (at(0, 1, mid) < p) lo = mid;
    else hi = mid;
  }
  return at(0.55, 0.17, (lo + hi) / 2);
}

/**
 * Where each dot goes along the line, in pixels: by date, the distance between two dots in step with the days
 * between them, the first and last at the ends; dots closer than MIN_GAP (the same day) pushed just far enough apart
 * that both show. The line grows past `width` only when it must.
 */
function place(days: number[], width: number, endRight = END, minGap = MIN_GAP, start = END): number[] {
  const n = days.length;
  if (n === 0 || width === 0) return [];
  const span = Math.max(width - start - endRight, minGap * (n - 1));
  const d0 = days[0]!;
  const range = days.at(-1)! - d0;
  const xs = days.map((d, i) => start + (range > 0 ? ((d - d0) / range) * span : n > 1 ? (i / (n - 1)) * span : span / 2));
  // Forward: no dot closer than MIN_GAP to the one before it; then back from the end, so the last stays put.
  for (let i = 1; i < n; i++) xs[i] = Math.max(xs[i]!, xs[i - 1]! + minGap);
  const end = start + span;
  if (xs[n - 1]! > end) {
    xs[n - 1] = end;
    for (let i = n - 2; i >= 0; i--) xs[i] = Math.min(xs[i]!, xs[i + 1]! - minGap);
  }
  return xs;
}

/**
 * Below or above the line for each label, left to right: below where there's room after the last label below, else
 * above where there's room after the last above, else whichever side has more. `pinned` stays below.
 */
function labelSides(xs: number[], labelW: number, pinned: number): ('below' | 'above')[] {
  let below = -Infinity;
  let above = -Infinity;
  return xs.map((x, i) => {
    const side = i === pinned || x - below >= labelW ? 'below' : x - above >= labelW ? 'above' : x - below >= x - above ? 'below' : 'above';
    if (side === 'below') below = x;
    else above = x;
    return side;
  });
}

/**
 * What a draft changed from the one before it, as a git log shows a commit: words added in green, words removed in
 * red ("+12 −3"). A click opens that comparison. The first draft has nothing before it.
 */
function DiffStat({
  segment,
  onOpen,
}: {
  segment: { a: ProjectDraft; b: ProjectDraft; redline: Redline; total: number } | undefined;
  onOpen: (s: { a: ProjectDraft; b: ProjectDraft }) => void;
}) {
  if (!segment) return <span className="timeline-diff first">First draft</span>;
  const { wordsInserted: added, wordsDeleted: removed } = segment.redline.stats;
  const title = `${plural(added, 'word')} added and ${plural(removed, 'word')} removed since ${segment.a.name}, in ${plural(segment.total, 'paragraph')}`;
  return (
    <button className="timeline-diff" onClick={() => onOpen(segment)} title={`${title}. Click to review.`}>
      {added === 0 && removed === 0 ? (
        <span className="same">No changes</span>
      ) : (
        <>
          <span className="added">+{formatCount(added)}</span>
          <span className="removed">−{formatCount(removed)}</span>
        </>
      )}
    </button>
  );
}

/** A draft's date, shown as "15 Mar 2026"; a click turns it into a date field. Enter or leaving it saves; Escape doesn't. */
export function DateField({ date, onChange }: { date: DraftDate; onChange: (iso: string) => void }) {
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  function commit() {
    const v = input.current?.value ?? '';
    setEditing(false);
    if (/^\d{4}-\d{2}-\d{2}$/.test(v) && v !== date.iso) onChange(v);
  }

  if (editing) {
    return (
      <input
        ref={input}
        type="date"
        className="timeline-date-input"
        defaultValue={date.iso}
        aria-label="Date of this draft"
        onBlur={commit}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === 'Enter') commit();
          else if (e.key === 'Escape') setEditing(false);
        }}
      />
    );
  }
  const where = SOURCE[date.source] + (date.text ? `: “${date.text}”` : '');
  return (
    <>
      <button className="timeline-date" onClick={() => setEditing(true)} title={`${where}. Click to change.`}>
        {formatDay(date.iso)}
        <Pencil size={12} strokeWidth={1.8} aria-hidden="true" />
      </button>
      <span className="timeline-source">{SOURCE[date.source]}</span>
    </>
  );
}

/**
 * A compact timeline's card for a draft, trailing the pointer as if pulled along on a short string (each frame it
 * closes a share of the gap). Its numbers roll like an odometer (Odometer): up from 0 on first showing, then over to
 * the next draft's as the pointer moves on.
 */
function Tip({
  draft,
  segment,
  x,
  y,
  leaving,
}: {
  draft: ProjectDraft;
  segment: { redline: Redline } | undefined;
  x: number;
  y: number;
  /** Fading out (useTipPresence). */
  leaving: boolean;
}) {
  const stats = segment?.redline.stats;
  const ref = useRef<HTMLDivElement>(null);
  const target = useRef({ x, y });
  target.current = { x, y };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = { ...target.current };
    let raf = 0;
    const step = () => {
      const t = target.current;
      const k = reduce ? 1 : 0.2;
      at.x += (t.x - at.x) * k;
      at.y += (t.y - at.y) * k;
      // Kept inside the window: by the right edge it can't trail to the right of the pointer.
      el.style.left = `${Math.min(at.x + 14, window.innerWidth - el.offsetWidth - 8)}px`;
      el.style.top = `${at.y + 18}px`;
      raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, []);
  return createPortal(
    <div className={leaving ? 'timeline-tip leaving' : 'timeline-tip'} ref={ref} aria-hidden="true">
      <span className="timeline-diff first">
        {!stats ? (
          'First draft'
        ) : stats.wordsInserted === 0 && stats.wordsDeleted === 0 ? (
          'No changes'
        ) : (
          <>
            <span className="added">
              +<Odometer value={stats.wordsInserted} />
            </span>
            <span className="removed">
              −<Odometer value={stats.wordsDeleted} />
            </span>
          </>
        )}
      </span>
      <span className="timeline-tip-date">{formatDay(draft.date.iso)}</span>
      <span className="timeline-source">{SOURCE[draft.date.source]}</span>
    </div>,
    document.body,
  );
}

/**
 * A number shown as an odometer: each digit a strip of 0–9 behind a one-line window, rolled to its place. Digits are
 * keyed from the right, so moving to a new value rolls each place from where it was; a place that's new (the number
 * grew a digit) rolls up from 0, as every place does on first showing. The rightmost digits roll a little later.
 */
export function Odometer({ value }: { value: number }) {
  const chars = [...formatCount(value)];
  let place = 0;
  const cells = chars
    .map((c, i) => ({ c, i }))
    .reverse()
    .map(({ c, i }) =>
      /\d/.test(c) ? (
        <OdometerDigit key={`d${place}`} digit={Number(c)} place={place++} />
      ) : (
        <span key={`s${i}-${place}`}>{c}</span>
      ),
    )
    .reverse();
  return <span className="odometer">{cells}</span>;
}

function OdometerDigit({ digit, place }: { digit: number; place: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    // Two frames: so a new digit is painted at 0 before it rolls.
    let raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => setShown(digit))));
    return () => cancelAnimationFrame(raf);
  }, [digit]);
  return (
    <span className="odometer-digit">
      <span className="odometer-strip" style={{ transform: `translateY(${-shown * 10}%)`, transitionDelay: `${place * 40}ms` }}>
        {'0123456789'.split('').map((n) => (
          <span key={n}>{n}</span>
        ))}
      </span>
    </span>
  );
}

/** A small card of the draft's first page, rising above its dot (and tipping over a little) while it's pointed at. */
function Peek({ draft, x, y }: { draft: ProjectDraft; x: number; y: number }) {
  const ratio = draft.layout.page.widthPt / draft.layout.page.heightPt;
  const w = 116;
  const h = w / ratio;
  const top = Math.max(16, y - h - 18);
  // On the page itself, so a moved, scaled or blurred section around the timeline (the Home tab's details) doesn't
  // move it off the dot or blur it.
  return createPortal(
    <div className="timeline-peek" style={{ left: x - w / 2, top, width: w, height: h } as CSSProperties} aria-hidden="true">
      <PageSheet draft={draft} />
    </div>,
    document.body,
  );
}

/** The whole draft, its pages as in the review, over the timeline. Escape or the close button puts it away. */
function DraftViewer({ draft, onSetDate, onClose }: { draft: ProjectDraft; onSetDate: (iso: string) => void; onClose: () => void }) {
  const items = useMemo<DocItem[]>(
    () => draft.doc.paragraphs.map((p, i) => ({ block: i, number: i + 1, changed: false, align: p.align, content: <Styled part={p} /> })),
    [draft],
  );
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // On the page itself, like the peek.
  return createPortal(
    <div className="draft-viewer" role="dialog" aria-modal="true" aria-label={draft.name} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="draft-viewer-sheet">
        <button className="icon-btn draft-viewer-close" onClick={onClose} aria-label="Close" title="Close (Esc)">
          <X size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
        {/* The draft's date, corrected here (the dot moves with it). */}
        <div className="draft-viewer-date">
          <DateField date={draft.date} onChange={onSetDate} />
        </div>
        <DocPane name={draft.name} role={formatDay(draft.date.iso)} layout={draft.layout} items={items} scrollRef={() => {}} />
      </div>
    </div>,
    document.body,
  );
}
