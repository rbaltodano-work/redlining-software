// Compare Drafts: a stage, not a form. Two pages side by side, centred in the space right of the sidebar, each blank
// ("Click to Upload Document"; comparing a project's own drafts, "Choose a Draft", which lists them) until its draft
// is chosen, then showing that draft's first page. Under them, one
// button and one line saying the one thing left to do; the button takes focus the moment both drafts are in. On
// Compare the pages fly into the review, where they land as a stack (pageFlight.ts). Past comparisons live in the
// sidebar, so nothing else competes here.
import { ArrowLeft, ArrowLeftRight, CircleCheck } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type DragEvent } from 'react';
import { dayNumber, isProjectDraft, type Draft, type Project, type ProjectDraft, type Run, type Slot } from '../model.ts';
import { DraftPage } from './DraftPage.tsx';
import { shortName, TimelinePage } from './TimelinePage.tsx';
import { Notice, titleCase } from './ui.tsx';

const isDocx = (f: File) => /\.docx$/i.test(f.name);

/** A duration token, in ms. */
function ms(token: string, fallback: number): number {
  const v = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token));
  return Number.isFinite(v) ? v : fallback;
}

/** An element's own turn, in degrees. */
function turnOf(el: Element): number {
  const t = getComputedStyle(el).transform;
  const r = getComputedStyle(el).rotate;
  const fromTransform = t === 'none' ? 0 : (() => { const m = new DOMMatrix(t); return (Math.atan2(m.b, m.a) * 180) / Math.PI; })();
  return fromTransform + (r && r !== 'none' ? Number.parseFloat(r) : 0);
}

export function ComparePage({
  drafts,
  loadError,
  runs,
  addingTo,
  onFiles,
  onClear,
  onSwap,
  onSamples,
  onCompare,
  onBack,
  onSampleRevision,
  existing,
  project,
}: {
  drafts: Record<Slot, Draft | null>;
  loadError: { slot: Slot; message: string } | null;
  runs: Run[];
  /** The project the revised draft is going into, or null for a new project. */
  addingTo: string | null;
  /** Files for slots; the app reads them. */
  onFiles: (files: Partial<Record<Slot, File>>) => void;
  onClear: (slot: Slot) => void;
  onSwap: () => void;
  onSamples: () => void;
  onCompare: () => void;
  /** Adding to a project: leaves without adding, back to the project's Home. */
  onBack: () => void;
  /** Adding to a project: fills the revised page with a made-up next draft, for testing. */
  onSampleRevision: () => void;
  /** The project being added to or compared in, for the drafts' numbers on their tags. */
  project?: Project | null;
  /** Compare Existing: two drafts already in the project, the one beside the latest picked on its timeline. */
  existing?: {
    project: Project;
    onSet: (drafts: Record<Slot, Draft | null>) => void;
    onSetDate: (draftId: number, iso: string) => void;
    onOpenPair: (original: ProjectDraft, revised: ProjectDraft) => void;
  } | null;
}) {
  const { original, revised } = drafts;
  const ready = original !== null && revised !== null;
  const [over, setOver] = useState(false);
  const compareRef = useRef<HTMLButtonElement>(null);
  // The pages' entrance plays once, when the page opens.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 900);
    return () => clearTimeout(t);
  }, []);

  // Adding to a project, Escape leaves too (unless a field or a pop-up has it).
  useEffect(() => {
    if (!addingTo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable], [role="dialog"], [role="listbox"]')) return;
      onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addingTo, onBack]);

  // Compare Existing: a dot picks a draft for the empty side (see `placing`). Its page
  // flies there from the dot's peek (or the dot itself): the peek goes in the same frame as the page appears where it
  // was, then the page moves, straightens and grows into place. `landing` keeps the page from playing its own
  // entrance (and from fading its text in) on top of the flight.
  const [landing, setLanding] = useState<Slot | null>(null);
  const flight = useRef<{ slot: Slot; cx: number; cy: number; w: number; turn: number } | null>(null);
  const stage = useRef<HTMLElement>(null);
  /** Where a picked draft goes: with a page empty, onto it (the left first, when both are); with both full, beside the
   * right page's draft, the earlier of the two on the left. */
  function placing(d: ProjectDraft): { next: Record<Slot, Draft | null>; slot: Slot } | null {
    const same = (x: Draft | null) => !!x && isProjectDraft(x) && x.id === d.id;
    if (!original || !revised) {
      if (same(original) || same(revised)) return null;
      return original ? { next: { original, revised: d }, slot: 'revised' } : { next: { original: d, revised }, slot: 'original' };
    }
    if (same(revised)) return null;
    const next = dayNumber(d.date.iso) <= dayNumber(revised.date.iso) ? { original: d, revised } : { original: revised, revised: d };
    return { next, slot: next.original === d ? 'original' : 'revised' };
  }
  function pick(d: ProjectDraft) {
    const placed = existing && placing(d);
    if (!existing || !placed) return;
    const { next, slot } = placed;
    const peek = document.querySelector<HTMLElement>('.timeline-peek');
    const from = peek ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (from && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const r = from.getBoundingClientRect();
      flight.current = { slot, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: from.offsetWidth, turn: peek ? turnOf(peek) : 0 };
    }
    setLanding(slot);
    justPicked.current = true;
    const flightMs = ms('--t-flight', 560);
    rushUntil.current = performance.now() + flightMs;
    setFresh(slot);
    window.setTimeout(() => setFresh((f) => (f === slot ? null : f)), flightMs);
    existing.onSet(next);
  }
  /** Compare Existing, from a page's menu: the draft goes on that page, as chosen. No flight: the page settles in. */
  function pickInto(slot: Slot, d: ProjectDraft) {
    if (!existing) return;
    const flightMs = ms('--t-flight', 560);
    rushUntil.current = performance.now() + flightMs;
    setFresh(slot);
    window.setTimeout(() => setFresh((f) => (f === slot ? null : f)), flightMs);
    if (landing === slot) setLanding(null);
    justPicked.current = true;
    existing.onSet({ ...drafts, [slot]: d });
  }
  useLayoutEffect(() => {
    const f = flight.current;
    flight.current = null;
    const el = f && stage.current?.querySelector<HTMLElement>(`.draft-page.filled[data-slot="${f.slot}"]`);
    if (!f || !el) return;
    const r = el.getBoundingClientRect();
    const duration = ms('--t-flight', 560);
    el.animate(
      [
        { translate: `${f.cx - (r.left + r.width / 2)}px ${f.cy - (r.top + r.height / 2)}px`, scale: String(f.w / el.offsetWidth), rotate: `${f.turn}deg` },
        { translate: '0 0', scale: '1', rotate: '0deg' },
      ],
      { duration, easing: 'cubic-bezier(0.55, 0, 0.17, 1)' },
    );
  }, [original, revised]);

  // Compare Existing: a dotted line from each draft's dot up to its page's title, the dots always moving along it into
  // the page. While a dot is pointed at, a darker line draws in from it to the page it would fill as that page's own
  // line drains into the page; when the pointer leaves, the darker line drains and the page's own draws back in. Picked, the line stays dark while the page flies in, its dots rushing along,
  // then slows to its usual pace and fades to the faint line. Measured from the DOM after layout, and again whenever
  // anything inside moves (a resize, an entrance ending, the timeline scrolling).
  const inner = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const maskId = useId().replace(/:/g, '');
  const [hovered, setHovered] = useState<ProjectDraft | null>(null);
  /** Pointed at from a page's menu rather than on the timeline: the page it would fill is that page. */
  const [hoverSlot, setHoverSlot] = useState<Slot | null>(null);
  /** Hover lines draining away after the pointer left their dot. */
  const [leaving, setLeaving] = useState<{ id: number; slot: Slot; n: number }[]>([]);
  const leavingN = useRef(0);
  /** The page just picked: its line stays dark until the page has landed. */
  const [fresh, setFresh] = useState<Slot | null>(null);
  const justPicked = useRef(false);
  /** Until when the dots rush (the flight). */
  const rushUntil = useRef(0);
  /** Each line: its path, dark (pointed at, or just picked) or faint, and its mask's state: whole, drawing in from the
   * dot, or draining into the page. */
  const [lines, setLines] = useState<{ key: string; d: string; dark: boolean; reveal: 'shown' | 'drawing' | 'draining' }[]>([]);
  /** Page lines that have drained away for a pointed-at dot: they draw back in (rather than just showing) once it's left. */
  const drained = useRef(new Set<string>());

  /** The page a pointed-at draft would fill, unless it is already there. */
  function previewSlot(d: ProjectDraft): Slot | null {
    if (hoverSlot) return Object.values(drafts).some((x) => x && isProjectDraft(x) && x.id === d.id) ? null : hoverSlot;
    const slot = placing(d)?.slot;
    const there = slot && drafts[slot];
    return slot && !(there && isProjectDraft(there) && there.id === d.id) ? slot : null;
  }

  function peekAt(d: ProjectDraft | null, slot: Slot | null = null) {
    if (hovered && d?.id !== hovered.id) {
      const slot = previewSlot(hovered);
      if (justPicked.current) justPicked.current = false;
      else if (slot) {
        const g = { id: hovered.id, slot, n: ++leavingN.current };
        setLeaving((gs) => [...gs, g]);
        window.setTimeout(() => setLeaving((gs) => gs.filter((x) => x.n !== g.n)), ms('--t-move', 380) + 60);
      }
    }
    setHovered(d);
    setHoverSlot(d ? slot : null);
  }

  useLayoutEffect(() => {
    const root = inner.current;
    if (!existing || !root) return setLines([]);
    const preview = hovered ? previewSlot(hovered) : null;
    let raf = 0;
    const measure = () => {
      const box = root.getBoundingClientRect();
      const out: typeof lines = [];
      // From the dot to the page: the way the dots move.
      const line = (slot: Slot, id: number, key: string, dark: boolean, reveal: (typeof lines)[number]['reveal']) => {
        const cap = root.querySelector(`.draft-card[data-slot="${slot}"] .draft-page-caption`);
        const dot = root.querySelector(`.timeline-stop[data-draft="${id}"] .timeline-dot`);
        if (!cap || !dot) return;
        const c = cap.getBoundingClientRect();
        const t = dot.getBoundingClientRect();
        const x1 = t.left + t.width / 2 - box.left;
        const y1 = t.top - box.top - 8;
        const x2 = c.left + c.width / 2 - box.left;
        const y2 = c.bottom - box.top + 6;
        const my = (y1 + y2) / 2;
        out.push({ key, d: `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`, dark, reveal });
      };
      // Each page's own line, keyed by its draft (a new draft on the page is a new line, shown whole). It drains while
      // a dot would take its page, and draws back in after.
      for (const slot of ['original', 'revised'] as const) {
        const d = drafts[slot];
        if (!d || !isProjectDraft(d)) continue;
        const key = `${slot}-${d.id}`;
        if (slot === preview) drained.current.add(key);
        line(slot, d.id, key, fresh === slot, slot === preview ? 'draining' : drained.current.has(key) ? 'drawing' : 'shown');
      }
      for (const g of leaving) line(g.slot, g.id, `leaving-${g.n}`, true, 'draining');
      // Keyed by the draft, so each new dot pointed at draws its own line afresh.
      if (hovered && preview) line(preview, hovered.id, `preview-${hovered.id}`, true, 'drawing');
      setLines(out);
    };
    const later = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    measure();
    const ro = new ResizeObserver(later);
    ro.observe(root);
    const track = root.querySelector('.timeline-track');
    root.addEventListener('animationend', later);
    root.addEventListener('transitionend', later);
    track?.addEventListener('scroll', later);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      root.removeEventListener('animationend', later);
      root.removeEventListener('transitionend', later);
      track?.removeEventListener('scroll', later);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.project, original, revised, hovered, hoverSlot, leaving, fresh]);

  // The dots' march: one offset for every line, moved each frame at a speed that eases toward its target (quick to
  // rush, slower to settle), so a change of pace never jumps the dots.
  const hasLines = !!existing;
  useEffect(() => {
    const el = svg.current;
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const NORMAL = 14; // px a second
    const RUSH = 150;
    let raf = 0;
    let last = performance.now();
    let speed = NORMAL;
    let offset = 0;
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const target = now < rushUntil.current ? RUSH : NORMAL;
      speed += (target - speed) * (1 - Math.exp(-dt / (target > speed ? 90 : 280)));
      offset = (offset - (speed * dt) / 1000) % 6; // the dots' spacing (stroke-dasharray 0 6)
      el.style.setProperty('--march', `${offset.toFixed(2)}px`);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [hasLines]);

  // The next step is the primary button: give it focus as soon as it can be pressed.
  useEffect(() => {
    if (ready) compareRef.current?.focus({ preventScroll: true });
  }, [ready]);

  // Dropping two files fills both slots, older first. One file fills the first empty slot.
  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    const docx = files.filter(isDocx);
    const list = docx.length > 0 ? docx : files;
    if (list.length >= 2) {
      const [a, b] = [...list].sort((x, y) => x.lastModified - y.lastModified);
      onFiles({ original: a, revised: b });
    } else if (list[0]) {
      onFiles({ [!original ? 'original' : 'revised']: list[0] });
    }
  }

  // Each page's draft number: its place in the project (by date, as the timeline has them); a new draft for the
  // project comes after the last; with no project yet, the original is Draft 1 and the revised Draft 2.
  function numberOf(slot: Slot): number {
    const d = drafts[slot];
    if (!project) return slot === 'original' ? 1 : 2;
    const at = d && isProjectDraft(d) ? project.drafts.findIndex((x) => x.id === d.id) : -1;
    return at >= 0 ? at + 1 : project.drafts.length + 1;
  }

  const next =
    !original && !revised
      ? 'Start with the original draft, or drop both files at once.'
      : !revised
        ? 'Now choose the revised draft.'
        : 'Now choose the original draft.';

  return (
    <main
      ref={stage}
      className={['page compare-stage', over && 'over', existing && 'existing'].filter(Boolean).join(' ')}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={drop}
    >
      {addingTo && (
        <button className="btn ghost page-back compare-back" onClick={onBack} title="Back without adding a draft (Esc)">
          <ArrowLeft size={15} strokeWidth={1.7} aria-hidden="true" />
          {titleCase(addingTo)}
        </button>
      )}
      <div className="stage" ref={inner}>
        {existing && (
          <svg className="compare-lines" aria-hidden="true" ref={svg}>
            {lines.map((l) => (
              // Each line masked by a solid copy of its path, revealed (drawn in from the dot) or hidden (drained into
              // the page) along its length.
              <g key={l.key}>
                <mask id={`${maskId}-${l.key}`} maskUnits="userSpaceOnUse" x="-10000" y="-10000" width="20000" height="20000">
                  <path d={l.d} pathLength={1} className={`compare-lines-reveal ${l.reveal}`} />
                </mask>
                <path d={l.d} className={l.dark ? 'dark' : undefined} mask={`url(#${maskId}-${l.key})`} />
              </g>
            ))}
          </svg>
        )}
        <header className="stage-head">
          <h1 className="page-title">{addingTo && !existing ? 'Add a Draft' : 'Compare Drafts'}</h1>
        </header>

        <div className={intro ? 'drafts-pages intro' : 'drafts-pages'}>
          {(['original', 'revised'] as const).map((slot) => (
            <div key={slot} className="draft-card" data-slot={slot}>
              <DraftPage
                slot={slot}
                draft={drafts[slot]}
                next={!drafts[slot] && (slot === 'original' || !!original)}
                landing={landing === slot}
                number={numberOf(slot)}
                onFile={(f) => {
                  if (landing === slot) setLanding(null);
                  onFiles({ [slot]: f });
                }}
                onClear={() => onClear(slot)}
                choices={
                  existing
                    ? {
                        drafts: existing.project.drafts,
                        otherId: (() => {
                          const o = drafts[slot === 'original' ? 'revised' : 'original'];
                          return o && isProjectDraft(o) ? o.id : null;
                        })(),
                        numberOf: (d) => existing.project.drafts.findIndex((x) => x.id === d.id) + 1,
                        nameOf: (d) => shortName(d.name, existing.project.name),
                        onChoose: (d) => pickInto(slot, d),
                        onPoint: (d) => {
                          if (d?.id !== hovered?.id || (d && hoverSlot !== slot)) peekAt(d, slot);
                        },
                      }
                    : undefined
                }
              />
            </div>
          ))}
          {/* Between the pages: the swap, and the next step itself. */}
          <div className="drafts-middle">
            <button className="icon-btn swap-btn" onClick={onSwap} disabled={!original && !revised} aria-label="Swap drafts" title="Swap drafts">
              <ArrowLeftRight size={16} strokeWidth={1.7} aria-hidden="true" />
            </button>
            <button ref={compareRef} className="btn primary lg compare-btn" disabled={!ready} onClick={onCompare}>
              Compare Drafts
            </button>
          </div>
        </div>

        <div className="stage-foot">
          {/* Compare Existing says nothing here: the lines and the timeline show the next step. */}
          {!existing && (
            <p className={ready ? 'next-step ready' : 'next-step'} aria-live="polite">
              {ready ? (
                <>
                  <CircleCheck size={16} strokeWidth={1.7} aria-hidden="true" />
                  Ready. The revised draft will be marked against the original.
                </>
              ) : (
                next
              )}
            </p>
          )}
          {loadError && (
            <Notice kind="err" lead={`Couldn’t read the ${loadError.slot} draft.`}>
              {loadError.message}
            </Notice>
          )}
          {addingTo && !existing && original && !revised && (
            <p className="samples-line">
              No file handy?{' '}
              <button className="text-btn" onClick={onSampleRevision}>
                Generate a sample draft
              </button>
            </p>
          )}
          {runs.length === 0 && !original && !revised && (
            <p className="samples-line">
              No files handy?{' '}
              <button className="text-btn" onClick={onSamples}>
                Try it with sample drafts
              </button>
            </p>
          )}
          {existing && (
            // The project's drafts: a dot picks the draft for the empty side; the two on the pages are marked.
            <div className="compare-timeline">
              <TimelinePage
                project={existing.project}
                runs={runs}
                onOpenPair={existing.onOpenPair}
                onSetDate={existing.onSetDate}
                onPick={pick}
                onPeek={(d) => peekAt(d)}
                pointed={hoverSlot ? (hovered?.id ?? null) : null}
                picked={[original, revised].flatMap((d) => (d && isProjectDraft(d) ? [d.id] : []))}
                compact
              />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
