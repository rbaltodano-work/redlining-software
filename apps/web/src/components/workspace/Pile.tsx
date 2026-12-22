// The project's drafts as a pile beside the Record, as the Shelf has them: the latest on top, two edges showing behind.
// The row's pages go there when the Crown Fold goes over: at first they go with the timeline, and a moment later they come
// down into the pile, oldest first, on their own clock. The same the other way when it goes back over: the pile blurs,
// shrinks and fades with the rest of the Record, and each page comes clear again as it flies to its place. (Closing a project
// gathers them into the Shelf's pile as a view transition, zoom.ts; here the page scrolls under them meanwhile, so the
// pile's own sheets do the flying.)
import { useCallback, useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import type { ProjectDraft } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import { formatCount } from '../ui.tsx';
import { ease, VEIL, type Aim, type Look } from '../useScrollGate.ts';
import { followThumbs, veilThumb } from './thumbBlur.ts';

/** How a sheet lies under the latest, by how far back it is (1 or 2): degrees and px, as on the Shelf. workspace.css
 * `.rc-page` has the same; change one, change both. */
const LIE = { turn: 2, x: 4, y: -2 };
/** From the fold going over to the first page setting off (ms); until then they go with the page. */
const DELAY = 250;
/** Between one page setting off and the next (ms), as closing a project has it, and at most between the first and last. */
const STAGGER = 35;
const SPREAD = 240;
/** How far off the edge of the screen a page waits at most (px, its shadow out of sight): from further, most of its way
 * would be unseen. */
const CLEAR = 32;
/** How near its rest the page has landed: scrollTop is rounded to the display's own pixels, so it can stop just short. */
const LANDED = 0.002;

/** How far under the latest a sheet lies: the third and those before it squarely under the second. */
const under = (i: number, count: number) => Math.min(2, count - 1 - i);

export function Pile({ ref, drafts, name, carried }: { ref: RefObject<HTMLDivElement | null>; drafts: ProjectDraft[]; name: (d: ProjectDraft) => string; /** The pages are here, not on the row: a zoom to another view flies them from here. */ carried: boolean }) {
  const { page } = drafts.at(-1)!.layout;
  return (
    <div className="rc-pile-room" aria-hidden="true">
      <div className="rc-pile" ref={ref} style={{ '--ratio': page.widthPt / page.heightPt } as CSSProperties}>
        {/* Each page's number and name, as under it on the timeline: out of sight until its page is brought out
            (reach.ts), when it grows in under it. */}
        {drafts.map((d, i) => (
          <div key={`caption-${d.id}`} className="rc-caption" data-draft={d.id}>
            <span className="tb-name">
              <span className="tb-number">{formatCount(i + 1)}</span>
              <span className="tb-name-text">{name(d)}</span>
            </span>
          </div>
        ))}
        {drafts.map((d, i) => (
          <div
            key={d.id}
            data-draft={d.id}
            className={['rc-page', carried && 'vt', drafts.length - 1 - i > 2 && 'buried'].filter(Boolean).join(' ')}
            style={{ aspectRatio: String(d.layout.page.widthPt / d.layout.page.heightPt), '--n': under(i, drafts.length), '--vt': `d-${d.id}` } as CSSProperties}
          >
            <PageSheet draft={d} />
          </div>
        ))}
      </div>
    </div>
  );
}

export const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
/** A duration token in ms ("560ms", or ".56s" once the build has shortened it). */
export const time = (name: string) => {
  const v = token(name);
  return (parseFloat(v) || 0) * (v.endsWith('ms') ? 1 : 1000);
};

/** Takes the reveal's look off the pile. */
const unveil = (p: HTMLElement) => {
  for (const prop of ['opacity', 'filter', 'scale', 'transform-origin']) p.style.removeProperty(prop);
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where a sheet is drawn: its bottom left corner on screen, which it turns and grows about, its size, how much shows, and
 * how clear it is of the reveal's veil (0 to 1). */
interface Spot { x: number; y: number; turn: number; scale: number; seen: number; clear: number }
interface Flight {
  /** When the first sets off. */
  began: number;
  /** Still in the pile, which goes with the Record: they are placed one by one only from when the first sets off. */
  piled: boolean;
  /** Not yet set off, a page goes with what it is on (the row, or the pile): it moves as far as that has from here. Null
   * for pages turned back in the air, which are on nothing. */
  riding: { x: number; y: number } | null;
  to: number;
  ms: number;
  step: number;
  /** Each page's place as the fold went over, as it sets off, and now. */
  start: Spot[];
  from: Spot[];
  now: Spot[];
  pages: HTMLElement[];
  sheets: HTMLElement[];
  frame: number;
  /** The gliding page has placed them since the last frame: once is enough, as each time the browser lays the page out. */
  placed: boolean;
}

/**
 * Takes the pages between the row and the pile. `fly` sends them, as the fold goes over: to the pile or back, with the
 * scrollTop the page is gliding to. `follow` is for every frame of the fold, with how far over the page is (0 to 1): the
 * pages cross the screen, not the page, so they are placed again whenever it scrolls. Which side has them is `data-here`
 * on the pile and `data-away` on the row (workspace.css); a push let go of moves none. `look` is the reveal's, which the
 * pile takes on while the pages are in it and the page is leaving.
 */
export function usePileFlight(row: RefObject<HTMLElement | null>, pile: RefObject<HTMLElement | null>, scroller: RefObject<HTMLElement | null>) {
  const flight = useRef<Flight | null>(null);
  /** Where the pages are, or are on their way to. */
  const gathered = useRef(false);
  /** The reveal does without its blur on a machine too slow for it; so do the pages. */
  const blurs = useRef(true);
  useEffect(() => () => cancelAnimationFrame(flight.current?.frame ?? 0), []);

  const land = useCallback(() => {
    const f = flight.current;
    const r = row.current;
    const p = pile.current;
    if (!r || !p) return;
    if (f) {
      cancelAnimationFrame(f.frame);
      for (const el of f.sheets) {
        for (const prop of ['translate', 'rotate', 'scale', 'opacity']) el.style.removeProperty(prop);
        veilThumb(el, '');
      }
      for (const el of f.pages) el.style.removeProperty('opacity');
    }
    flight.current = null;
    delete p.dataset.flying;
    if (gathered.current) return;
    unveil(p);
    delete p.dataset.here;
    delete r.dataset.away;
  }, [row, pile]);

  const place = useCallback(() => {
    const f = flight.current;
    const r = row.current;
    const p = pile.current;
    const s = scroller.current;
    if (!f || !r || !p || !s) return;
    const at = performance.now() - f.began;
    if (at >= f.ms + f.step * (f.sheets.length - 1)) return land();
    if (f.piled) {
      if (at < 0) return;
      // The first sets off. By now the pile has all but faded out: each takes the veil over from it, and flies out of it.
      // From where the pile is drawn, which has shrunk toward the foot of the screen with the rest of the Record.
      f.piled = false;
      const drawn = p.getBoundingClientRect();
      unveil(p);
      p.dataset.flying = '';
      const b = p.getBoundingClientRect();
      const size = drawn.width / b.width;
      f.riding = { x: b.left, y: b.bottom };
      f.start = f.sheets.map((_, i) => {
        const n = under(i, f.sheets.length);
        return { x: drawn.left + n * LIE.x * size, y: drawn.bottom + n * LIE.y * size, turn: n * LIE.turn, scale: 1, seen: 1, clear: 0 };
      });
      f.from = [...f.start];
    }
    // Everything is read before anything is written. They make for where the pile, or the row, will be on screen once
    // the page has come to rest: how far it has yet to scroll is taken off where that is now.
    const home = p.getBoundingClientRect();
    const ends = r.getBoundingClientRect();
    const left = f.to - s.scrollTop;
    const toGo = gathered.current ? Math.max(0, left) : Math.min(0, left);
    const places = f.pages.map((page) => page.getBoundingClientRect());
    const screen = s.getBoundingClientRect();
    const on = gathered.current ? ends : home;
    // They smear as they go, by how they cross the screen: the page is gliding under them.
    followThumbs(f.sheets, 80, true);
    f.sheets.forEach((sheet, i) => {
      const was = f.start[i]!;
      if (f.riding && at < i * f.step) {
        const y = was.y + on.bottom - f.riding.y;
        f.from[i] = {
          ...was,
          x: was.x + on.left - f.riding.x,
          y: gathered.current ? Math.max(y, screen.top - CLEAR) : Math.min(y, screen.bottom + CLEAR + home.height),
        };
      }
      const u = Math.min(1, Math.max(0, (at - i * f.step) / f.ms));
      const t = ease(u);
      const from = f.from[i]!;
      const b = places[i]!;
      const n = under(i, f.sheets.length);
      // One the row's end cuts off or fades changes over between the row's own page and the sheet, rather than popping.
      const cut = b.left < ends.left + 64 || b.right > ends.right - 64;
      const to: Spot = gathered.current
        ? { x: home.left + n * LIE.x, y: home.bottom - toGo + n * LIE.y, turn: n * LIE.turn, scale: 1, seen: 1, clear: 1 }
        : { x: b.left, y: b.bottom - toGo, turn: 0, scale: b.width / home.width, seen: cut ? 0 : 1, clear: 1 };
      const seen = gathered.current ? mix(from.seen, 1, Math.min(1, u * 4)) : mix(from.seen, to.seen, Math.max(0, u * 2.5 - 1.5));
      const now = { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t), turn: mix(from.turn, to.turn, t), scale: mix(from.scale, to.scale, t), seen, clear: mix(from.clear, 1, t) };
      f.now[i] = now;
      sheet.style.translate = `${(now.x - home.left).toFixed(2)}px ${(now.y - home.bottom).toFixed(2)}px`;
      sheet.style.rotate = `${now.turn.toFixed(3)}deg`;
      sheet.style.scale = (now.scale * mix(VEIL.scale, 1, now.clear)).toFixed(4);
      veilThumb(sheet, now.clear === 1 || !blurs.current ? '' : `blur(${((1 - now.clear) * VEIL.blur).toFixed(1)}px)`);
      // In sight sooner than it is clear, so there is something to see come clear.
      sheet.style.opacity = (seen * Math.min(1, now.clear * 2)).toFixed(3);
      f.pages[i]!.style.opacity = cut ? (1 - seen).toFixed(3) : '0';
    });
  }, [row, pile, scroller, land]);

  const fly = useCallback(
    (toPile: boolean, to: number) => {
      const r = row.current;
      const p = pile.current;
      if (!r || !p || toPile === gathered.current) return;
      gathered.current = toPile;
      const old = flight.current;
      const ms = time('--t-flight');
      const waiting = old !== null && performance.now() < old.began;
      // The labels under the row's pages go at once, and come back as the pages do (workspace.css `.tb-label`).
      if (toPile) r.dataset.bare = '';
      else {
        r.style.setProperty('--label-wait', `${waiting ? 0 : (old ? 0 : DELAY) + ms / 2}ms`);
        delete r.dataset.bare;
      }
      // Turned back before any has set off: they stay where they are.
      if (waiting) return land();
      const pages = [...r.querySelectorAll<HTMLElement>('.tb-draft[data-draft] > .tb-page')];
      const sheets = [...p.querySelectorAll<HTMLElement>('.rc-page')];
      const home = p.getBoundingClientRect();
      const ends = r.getBoundingClientRect();
      cancelAnimationFrame(old?.frame ?? 0);
      // From where each is: in the air, when turned back before landing; else on the row, as it is drawn, so one lifted
      // under the pointer is taken from there. (From the pile, it is worked out as the first sets off: `piled`.)
      const piled = !toPile && !old;
      const from = pages.map((page, i): Spot => {
        if (old?.now[i]) return old.now[i];
        const b = page.getBoundingClientRect();
        const cut = b.left < ends.left + 64 || b.right > ends.right - 64;
        return { x: b.left, y: b.bottom, turn: 0, scale: b.width / home.width, seen: cut ? 0 : 1, clear: 1 };
      });
      r.dataset.away = '';
      p.dataset.here = '';
      if (!ms || pages.length !== sheets.length) return land();
      if (!piled) p.dataset.flying = '';
      const step = Math.min(STAGGER, SPREAD / Math.max(1, sheets.length - 1));
      const f: Flight = {
        began: performance.now() + (old ? 0 : DELAY), piled, riding: toPile && !old ? { x: ends.left, y: ends.bottom } : null,
        to, ms, step, start: from, from: [...from], now: [...from], pages, sheets, frame: 0, placed: false,
      };
      flight.current = f;
      const run = () => {
        f.frame = requestAnimationFrame(run);
        if (!f.placed) place();
        f.placed = false;
      };
      run();
    },
    [row, pile, land, place],
  );

  /** The pages lie in the pile from the start: the Record come back to as it was left. */
  const settle = useCallback(() => {
    const r = row.current;
    const p = pile.current;
    if (!r || !p) return;
    gathered.current = true;
    r.dataset.bare = '';
    r.dataset.away = '';
    p.dataset.here = '';
  }, [row, pile]);

  const follow = useCallback(
    (along: number, look: Look, aim: Aim) => {
      if (look.opacity) blurs.current = look.filter !== '';
      const f = flight.current;
      const p = pile.current;
      if (p && (f ? f.piled : gathered.current)) Object.assign(p.style, look, look.scale && { transformOrigin: aim(p) });
      if (f) {
        f.placed = true;
        return place();
      }
      // Landed on the side they aren't on, however it got there: they come after it.
      if (along <= LANDED || along >= 1 - LANDED) fly(along > 0.5, scroller.current?.scrollTop ?? 0);
    },
    [pile, fly, place, scroller],
  );
  return { fly, follow, settle };
}
