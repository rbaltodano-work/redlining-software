// New Project: a place for each draft, in order, the first two there from the start; and a button that compares them. Files
// dropped anywhere fill the places and add more (draftOrder.ts). While files are held over the window, here or over Home,
// this same page is what asks for them (`held`): its places bare, waiting. Let go, it is already the page, and the drafts
// come up in the places that were waiting, so nothing is swapped for anything (App keeps the one instance throughout).
import { ArrowLeftRight, ArrowRight, Plus, Upload, X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { placeAfter, type Places } from '../../draftOrder.ts';
import type { Draft } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import { time, token } from '../../motion.ts';

const DOCX = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** An empty page is a US Letter one, as most drafts here are. Another shape is as tall, and narrower, in the same place. */
const BLANK = { widthPt: 612, heightPt: 792 };
/** An added place's way back out, closed without a file (ms). */
const CLOSE_MS = 420;

/** A page picked up is drawn this much larger. workspace.css `.lifted` says the same. */
const LIFT = 1.03;
/** A finger held still this long picks a page up; one that moves first scrolls (ms). */
const HOLD_MS = 280;
/** Carried this near an end of a row that scrolls, it scrolls, by up to a pixel a millisecond. */
const EDGE = 110;

const BLANK_RATIO = BLANK.widthPt / BLANK.heightPt;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Spot {
  x: number;
  y: number;
  w: number;
}

/** What is on a page: it comes up, unless it is only changing places (`moving`), when it was there already. */
function OnPage({ moving, className, style, children }: { moving: RefObject<boolean>; className: string; style?: CSSProperties; children: ReactNode }) {
  const [there] = useState(() => moving.current);
  return (
    <span className={there ? `${className} there` : className} style={style}>
      {children}
    </span>
  );
}

/** A button's words, which change as what it does does: the old ones go up as the new come in, and it widens or narrows to them. */
function Says({ children: words }: { children: string }) {
  const [said, setSaid] = useState<{ words: string; before: string | null }>({ words, before: null });
  if (said.words !== words) setSaid({ words, before: said.words });
  const el = useRef<HTMLSpanElement>(null);
  const width = useRef(0);
  useLayoutEffect(() => {
    const was = width.current;
    const now = (width.current = el.current!.offsetWidth);
    if (was && was !== now && !still()) el.current!.animate({ width: [`${was}px`, `${now}px`] }, { duration: time('--t-move'), easing: token('--ease') || 'ease' });
  }, [words]);
  return (
    <span ref={el} className="np-says">
      {said.before !== null && (
        <span key={`${said.before}-gone`} className="np-said" aria-hidden="true">
          {said.before}
        </span>
      )}
      <span key={words} className={said.before === null ? undefined : 'np-saying'}>
        {words}
      </span>
    </span>
  );
}

export function NewProject({
  places,
  held,
  overHome,
  leaving,
  firstId,
  onFiles,
  onClear,
  onRemove,
  onSwap,
  onMove,
  onStart,
}: {
  places: Places;
  /** Files are held over the window. */
  held: boolean;
  /** Over Home, which is still there under it: not the page yet. */
  overHome: boolean;
  /** Taken away again without being let go. */
  leaving: boolean;
  /** The id the first draft will have: each page flies to its place in the project by it. */
  firstId: number;
  /** Files chosen for a place, or for a new one after the last (`place` is how many there are). Says whether any could be read. */
  onFiles: (files: File[], place: number) => Promise<boolean>;
  /** Takes the draft out of a place, which stays. */
  onClear: (place: number) => void;
  /** Takes an empty place away. */
  onRemove: (place: number) => void;
  /** Changes the draft in a place with the one before it. */
  onSwap: (place: number) => void;
  /** Puts the draft in one place in another, those between moving over. */
  onMove: (from: number, to: number) => void;
  onStart: () => void;
}) {
  const start = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLInputElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const lineId = useId().replace(/\W/g, '');
  const count = places.filter((d) => d !== null).length;
  const ready = count >= 2 && !held;
  // Two in: comparing them is the next step, so Enter does it.
  useEffect(() => {
    if (ready) start.current?.focus({ preventScroll: true });
  }, [ready]);

  // The plus beside the last place: a place draws in round it as the others move over, and the file picker comes up; closed without a file, the place
  // goes and the plus is back. `at` is the place it is, until App has a draft there.
  const [adding, setAdding] = useState<{ at: number; closing: boolean; removed?: boolean } | null>(null);
  const extra = adding !== null && places.length === adding.at;
  const closing = extra && adding.closing;
  const shown: Places = extra ? [...places, null] : places;
  const add = () => {
    if (adding) return;
    setAdding({ at: places.length, closing: false });
    // With the row's first frame of moving over, so the two go together.
    requestAnimationFrame(() => more.current?.click());
  };
  const close = () => {
    setAdding((a) => a && { ...a, closing: true });
    window.setTimeout(() => setAdding(null), still() ? 0 : CLOSE_MS);
  };
  const closer = useRef(close);
  closer.current = close;
  // React has no onCancel for a file input.
  useEffect(() => {
    const input = more.current;
    const onCancel = () => closer.current();
    input?.addEventListener('cancel', onCancel);
    return () => input?.removeEventListener('cancel', onCancel);
  }, []);

  // Closed without a file, the plus has the focus again.
  useEffect(() => {
    if (closing) row.current?.querySelector<HTMLElement>('.np-add')?.focus({ preventScroll: true });
  }, [closing]);

  // The places glide to where they now stand when one is added, taken away or changes places: a draft from where it was,
  // an empty place from where that place was, one added from round the plus (and back to it), one for a file dropped out from
  // under the last. Measured by layout, which a glide under way doesn't alter; and again when the window's size changes,
  // which is not a move. A row longer than the window scrolls, and how far it had is part of where a place was seen.
  const scrolled = useRef(0);
  /** Files chosen from the plus are on their way in, at the row's end. */
  const toEnd = useRef(false);
  const [past, setPast] = useState({ start: false, end: false });
  /** How far the row scrolls: to the plus, not to a place on its way out. */
  const endOfRow = (r: HTMLElement) => {
    const last = [...r.querySelectorAll<HTMLElement>('.np-place:not(.closing)')].at(-1);
    return last ? Math.max(0, last.offsetLeft + last.offsetWidth + parseFloat(getComputedStyle(r).paddingRight) - r.clientWidth) : 0;
  };
  /** Its ends fade out where there is more past them, as the Table's do. */
  const readRow = () => {
    const r = row.current;
    if (!r) return;
    scrolled.current = r.scrollLeft;
    const start = r.scrollLeft > 4;
    const end = r.scrollLeft < endOfRow(r) - 4;
    setPast((p) => (p.start === start && p.end === end ? p : { start, end }));
  };
  const spots = useRef<{ drafts: Map<Draft, Spot>; at: Spot[]; plus: { x: number; y: number } }>({ drafts: new Map(), at: [], plus: { x: 0, y: 0 } });
  /** Where a place as wide as `w` is with the plus in its middle. */
  const roundPlus = (plus: { x: number; y: number }, w: number): Spot => ({ x: plus.x - w / 2, y: plus.y - (w * BLANK.heightPt) / BLANK.widthPt / 2, w });
  const measure = () => {
    const button = row.current?.querySelector<HTMLElement>('.np-add');
    const plus = button ? { x: button.offsetLeft + button.offsetWidth / 2, y: button.offsetTop + button.offsetHeight / 2 } : { x: 0, y: 0 };
    const els = [...(row.current?.querySelectorAll<HTMLElement>('.np-place') ?? [])];
    const at = els.map((el): Spot => {
      // On its way out it is no longer in the row: it goes to the plus, which is back beside the last place.
      if (el.classList.contains('closing')) {
        const to = roundPlus(plus, el.offsetWidth);
        el.style.left = `${to.x}px`;
        el.style.top = `${to.y}px`;
        return to;
      }
      return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth };
    });
    return { els, at, plus };
  };
  const keep = ({ at, plus }: { at: Spot[]; plus: { x: number; y: number } }) => {
    spots.current = { at, plus, drafts: new Map(places.flatMap((d, i) => (d && at[i] ? [[d, at[i]] as const] : []))) };
  };
  const latest = useRef({ keep, readRow });
  latest.current = { keep, readRow };
  useLayoutEffect(() => {
    const was = spots.current;
    const r = row.current!;
    const now = measure();
    keep(now);
    // To the end for a place added there, or to the first of those waiting for files that are held; the glide takes in the scroll.
    const before = scrolled.current;
    if (closing) r.scrollTo({ left: Math.min(before, endOfRow(r)), behavior: 'instant' });
    else if (adding || toEnd.current) r.scrollTo({ left: endOfRow(r), behavior: 'instant' });
    else if (held && was.at.length && now.at.length > was.at.length) {
      const first = now.at[places.indexOf(null)]!;
      r.scrollTo({ left: Math.min(endOfRow(r), first.x - now.at[0]!.x), behavior: 'instant' });
    }
    if (places.length >= was.at.length) toEnd.current = false;
    readRow();
    const over = scrolled.current - before;
    if (!was.at.length || still()) return;
    // The plus was hidden but for this: it comes along as a place goes.
    if (adding?.removed)
      r.querySelector('.np-add')?.animate({ transform: [`translate(${was.plus.x - now.plus.x + over}px, ${was.plus.y - now.plus.y}px)`, 'none'] }, { duration: CLOSE_MS, easing: token('--ease') || 'ease' });
    now.els.forEach((el, i) => {
      const to = now.at[i]!;
      const draft = places[i];
      const plus = extra && i === places.length;
      const from = (draft && was.drafts.get(draft)) ?? was.at[i] ?? (plus ? roundPlus(was.plus, to.w) : undefined);
      const start = from ?? was.at.at(-1)!;
      const dx = start.x - to.x + over;
      if (from && dx === 0 && from.y === to.y && from.w === to.w) return;
      el.animate(
        // Over the others all the way if it was carried here.
        { transform: [`translate(${dx}px, ${start.y - to.y}px) scale(${start.w / to.w})`, 'none'], ...(!from && { opacity: [0, 1] }), ...(draft && draft === dropped.current && { zIndex: ['3', '3'] }) },
        { duration: closing ? CLOSE_MS : time(dropped.current ? '--t-move' : '--t-flight'), easing: token('--ease') || 'ease' },
      );
    });
  }, [places, extra, closing]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const r = row.current;
    if (!r) return;
    const onScroll = () => latest.current.readRow();
    const ro = new ResizeObserver(() => {
      latest.current.keep(measure());
      latest.current.readRow();
    });
    ro.observe(r);
    r.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      ro.disconnect();
      r.removeEventListener('scroll', onScroll);
    };
  }, []);

  // Pages change places by the button between two, or carried: picked up past a few pixels of moving (a finger holds first), one
  // follows the pointer along the row and the others make room as it passes; let go, it settles where the room is.
  const moving = useRef(false);
  /** The draft just let go, for its glide home. */
  const dropped = useRef<Draft | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  /** Changes places with nothing on the pages coming up again, or fading from what the place was. */
  const rearrange = (change: () => void) => {
    const r = row.current!;
    moving.current = true;
    r.dataset.moving = '';
    flushSync(change);
    void r.offsetWidth;
    delete r.dataset.moving;
    moving.current = false;
  };
  /** An empty place goes as one added and closed without a file does, from where it is; those after it close up. */
  const remove = (i: number) => {
    if (i === places.length) return close();
    if (adding) return;
    const at = [...spots.current.at];
    const last = places.length - 1;
    at[last] = at[i]!;
    spots.current = { ...spots.current, at };
    rearrange(() => {
      setAdding({ at: last, closing: true, removed: true });
      onRemove(i);
    });
    window.setTimeout(() => setAdding(null), still() ? 0 : CLOSE_MS);
  };
  /** A page was carried, so the click that ends it isn't one on the page. */
  const carried = useRef(false);
  const letGo = useRef(() => {});
  useEffect(() => () => letGo.current(), []);
  const pickUp = (e: ReactPointerEvent<HTMLElement>, from: number) => {
    carried.current = false;
    const r = row.current;
    if (!r || e.button !== 0 || !e.isPrimary || held || adding || (e.target as Element).closest('button')) return;
    const el = e.currentTarget;
    const { pointerId, clientX: x0, clientY: y0, pointerType } = e;
    const touch = pointerType === 'touch';
    let [x, y, on, to, frame, left0, end, wraps] = [x0, y0, false, from, 0, 0, 0, false];
    let last = performance.now();
    let by = { x: 0, y: 0 };
    let at: Spot[] = [];
    const follow = () => {
      const now = performance.now();
      const passed = Math.min(50, now - last);
      last = now;
      if (!wraps) {
        const box = r.getBoundingClientRect();
        const push = Math.max(0, 1 - (box.right - x) / EDGE) - Math.max(0, 1 - (x - box.left) / EDGE);
        if (push) r.scrollTo({ left: Math.min(end, Math.max(0, r.scrollLeft + Math.max(-1, Math.min(1, push)) * passed)), behavior: 'instant' });
      }
      const home = at[from]!;
      // Along the row, a little past either end; where the places are in rows (a phone's width), anywhere.
      const dx = x - x0 + r.scrollLeft - left0;
      by = wraps ? { x: dx, y: y - y0 } : { x: Math.max(at[0]!.x - home.x - 40, Math.min(at.at(-1)!.x - home.x + 40, dx)), y: 0 };
      el.style.translate = `${by.x}px ${by.y}px`;
      const far = (s: Spot) => Math.hypot(s.x - home.x - by.x, s.y - home.y - by.y);
      const near = at.reduce((best, s, k) => (far(s) < far(at[best]!) ? k : best), 0);
      if (near !== to) setDrag({ from, to: (to = near) });
      frame = requestAnimationFrame(follow);
    };
    const lift = () => {
      on = carried.current = true;
      at = measure().at;
      left0 = r.scrollLeft;
      end = endOfRow(r);
      wraps = getComputedStyle(r).flexWrap === 'wrap';
      el.setPointerCapture(pointerId);
      setDrag({ from, to });
      follow();
    };
    const hold = touch ? window.setTimeout(lift, HOLD_MS) : 0;
    const finish = (put: boolean) => {
      letGo.current = () => {};
      window.clearTimeout(hold);
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMoved);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onCancel);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('touchmove', onTouch);
      window.removeEventListener('contextmenu', onMenu);
      if (!on) return;
      // The click comes with the press's end, if at all.
      window.setTimeout(() => (carried.current = false));
      el.style.translate = '';
      // Put back: it and the others glide home (workspace.css).
      if (!put || to === from) return setDrag(null);
      // Each is where it was last seen, for the places to glide from: the others already where they are going.
      const spot = at[from]!;
      const grown = (LIFT - 1) / 2;
      const seen = { x: spot.x + by.x - spot.w * grown, y: spot.y + by.y - (spot.w / BLANK_RATIO) * grown, w: spot.w * LIFT };
      spots.current = { ...spots.current, at, drafts: new Map(places.flatMap((d, k) => (d ? [[d, k === from ? seen : at[placeAfter(k, from, to)]!] as const] : []))) };
      scrolled.current = r.scrollLeft;
      dropped.current = places[from]!;
      rearrange(() => {
        setDrag(null);
        onMove(from, to);
      });
      dropped.current = null;
    };
    const onMoved = (m: PointerEvent) => {
      if (m.pointerId !== pointerId) return;
      ({ clientX: x, clientY: y } = m);
      if (on || Math.hypot(x - x0, y - y0) <= (touch ? 8 : 5)) return;
      if (touch) finish(false);
      else lift();
    };
    const onUp = (m: PointerEvent) => void (m.pointerId === pointerId && finish(true));
    const onCancel = () => finish(false);
    const onKey = (k: KeyboardEvent) => {
      if (!on || k.key !== 'Escape') return;
      k.preventDefault();
      k.stopPropagation();
      finish(false);
    };
    // A finger's page is carried, not scrolled past, and has no menu.
    const onTouch = (t: TouchEvent) => void (on && t.cancelable && t.preventDefault());
    const onMenu = (m: Event) => void (on && m.preventDefault());
    window.addEventListener('pointermove', onMoved);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onCancel);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('touchmove', onTouch, { passive: false });
    window.addEventListener('contextmenu', onMenu);
    letGo.current = onCancel;
  };
  /** Where the others make room for the page being carried. */
  const roomFor = (k: number): string | undefined => {
    if (!drag || k === drag.from) return undefined;
    const now = spots.current.at;
    const to = now[placeAfter(k, drag.from, drag.to)];
    return to && now[k] ? `${to.x - now[k].x}px ${to.y - now[k].y}px` : undefined;
  };

  // Places that come up together draw in one after another. Settled as each comes, so a later change doesn't start it again.
  const turns = useRef<number[]>([]);
  const had = turns.current.length;
  for (let k = had; k < shown.length; k++) turns.current[k] = Math.min(k - had, 6);
  turns.current.length = shown.length;

  let id = firstId;
  return (
    <main className={['ws-new', held && 'held', overHome && 'over-home', leaving && 'leaving'].filter(Boolean).join(' ')} aria-hidden={overHome || undefined}>
      <header className="np-head">
        <div aria-hidden={held}>
          <h1>New Project</h1>
          <p>Choose two drafts to compare, or drop in as many as you like.</p>
        </div>
        <div className="np-ask" aria-hidden={!held}>
          <h2>Drop Your Drafts</h2>
          <p>One Word file or many. They’re put in order by draft number or name.</p>
        </div>
      </header>

      <div className={['np-room', past.start && 'more-start', past.end && 'more-end'].filter(Boolean).join(' ')}>
        <div className={drag ? 'np-row dragging' : 'np-row'} ref={row}>
          {shown.map((draft, i) => {
            const page = draft?.layout.page ?? BLANK;
            const ratio = page.widthPt / page.heightPt;
            const added = extra && i === places.length;
            const flies = draft ? `d-${id++}` : undefined;
            return (
              // By place, not by draft: the page that was waiting is the one the draft comes up on.
              <div
                key={i}
                className={['np-place', draft && 'filled', added && 'added', added && closing && 'closing', drag?.from === i && 'lifted'].filter(Boolean).join(' ')}
                style={{ '--i': turns.current[i], ...(drag && drag.from !== i && { translate: roomFor(i) }) } as CSSProperties}
                onPointerDown={draft ? (e) => pickUp(e, i) : undefined}
                onClickCapture={(e) => {
                  if (!carried.current) return;
                  carried.current = false;
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                <div className="np-stand">
                  <div className="np-leaf" style={{ aspectRatio: String(ratio), width: `${Math.min(1, ratio / BLANK_RATIO) * 100}%` }}>
                    <label className="np-page">
                      <input
                        type="file"
                        className="sr-only"
                        accept={DOCX}
                        disabled={held}
                        aria-label={draft ? `Draft ${i + 1}: ${draft.name}. Choose another Word file` : `Choose draft ${i + 1}, a Word file`}
                        onChange={(e) => {
                          if (e.target.files?.length) void onFiles([...e.target.files], i);
                          e.target.value = '';
                        }}
                      />
                      <svg className="np-line" aria-hidden="true">
                        <mask id={`${lineId}-${i}`}>
                          <rect className="np-draw" pathLength={1} />
                        </mask>
                        <rect className="np-dash" mask={`url(#${lineId}-${i})`} />
                      </svg>
                      {draft ? (
                        <OnPage key={draft.name} moving={moving} className="np-sheet vt" style={{ '--vt': flies } as CSSProperties}>
                          <PageSheet draft={draft} />
                        </OnPage>
                      ) : (
                        <OnPage key="ask" moving={moving} className="np-cta">
                          <Upload size={24} strokeWidth={1.4} aria-hidden="true" />
                          <span>Choose a Word File</span>
                        </OnPage>
                      )}
                    </label>
                    {/* Takes the draft out; then, past the first two, the place. */}
                    {(draft || i > 1) && (
                      <button type="button" className="icon-btn np-clear" onClick={() => (draft ? onClear(i) : remove(i))} aria-label={draft ? `Take out ${draft.name}` : `Remove place ${i + 1}`} title={draft ? 'Take out' : 'Remove'}>
                        <X size={15} strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
                {/* The plus as it was pressed, fading as the place draws in round it. */}
                {added && !adding.removed && (
                  <span className="np-ghost" aria-hidden="true">
                    <Plus size={20} strokeWidth={1.7} />
                  </span>
                )}
                <span className="np-name">Draft {(drag ? placeAfter(i, drag.from, drag.to) : i) + 1}</span>
                <span className="np-file" title={draft?.name}>
                  {draft?.name ?? ' '}
                </span>
                {i > 0 && (
                  <button type="button" className="icon-btn np-swap" onClick={() => rearrange(() => onSwap(i))} disabled={!draft && !places[i - 1]} aria-label={`Swap drafts ${i} and ${i + 1}`} title="Swap these two">
                    <ArrowLeftRight size={16} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
          <div className="np-more">
            <button type="button" className={extra && !closing ? 'np-add away' : 'np-add'} onClick={add} aria-label="Add a draft" title="Add a draft">
              <Plus size={20} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
        </div>
        <input
          ref={more}
          type="file"
          className="sr-only"
          multiple
          tabIndex={-1}
          aria-hidden="true"
          accept={DOCX}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            if (!files.length) return;
            toEnd.current = true;
            void onFiles(files, places.length).then((read) => {
              if (read) return setAdding(null);
              toEnd.current = false;
              close();
            });
          }}
        />
      </div>

      <footer className="np-foot" inert={held}>
        {/* Two are compared; more are a project, opened at its row. One is a project too, with the next draft to come. */}
        <button ref={start} type="button" className="btn primary lg" disabled={count === 0} onClick={onStart}>
          <Says>{count === 1 ? 'Start With One Draft' : count > 2 ? 'Make Project' : 'Compare'}</Says>
          <ArrowRight size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </footer>
    </main>
  );
}
