// The pile answers what is pointed at in a clause unfolded on the Record: over its wording in one draft (`data-draft-ref`,
// HistoryTools.tsx ClauseHistory), that draft's page comes out from its place in the pile to stand just left of it,
// level with it; off it, the page goes home. Each page comes and goes by itself (owner, 2026-12-22): one sets off at once
// though another is still out or on its way, and whichever way a page is going, it gets there before it turns round. The
// pile's own sheets do the moving (Pile.tsx), so a click grows that same page into Compare (or Read) from wherever it has got to
// (zoom.ts). Where each is to stand, and when, is worked out here: the moving is a transition (workspace.css
// `.rc-pile[data-reaching]`).
import { useEffect, type RefObject } from 'react';
import { ease } from '../useScrollGate.ts';
import { time, token } from '../../motion.ts';
import { followThumbs } from './thumbBlur.ts';

/** The pointer can be off an entry this long before its page goes home, and the table still this long before one comes (ms). */
const LINGER = 90;
/** A page come out stays till its name is in under it: workspace.css `.rc-caption` starts it this long after the page (ms). */
const NAME_AFTER = 160;
/** The pages are still flying into the pile: looked at again after this (ms). */
const AGAIN = 40;
/** Between the page and the line down the drafts' wordings, clear of the dots on it, and the least between the page and the edge of
 * the screen (px). */
const GAP = 28;
const EDGE = 12;
/** On a narrow window the page may come this near the line, still clear of its dots (px). */
const NEAR = 12;
/** The pile grows by this and shrinks back while a page leaves it or comes home (owner, 2026-12-22). */
const SWELL = 0.05;
/** Between a line and the page under or over it, where there is no room beside the list (px). */
const CLEAR = 6;
/** The number and name under the page (px): workspace.css `.rc-caption`. */
const CAPTION = 34;

interface Box { left: number; top: number; right: number; bottom: number }

/** Where a page `w` by `h` stands for `by`, one of a list whose left edge is at `edge`: at the list's left, level with
 * the middle of `by`, inside `within` with its caption under it. With no room there, over the list's left end instead, just under `by` or over it. */
export function beside(by: Box, edge: number, w: number, h: number, within: Box): { x: number; y: number } {
  const x = Math.max(within.left + EDGE, edge - GAP - w);
  const under = by.bottom + CLEAR;
  const lowest = within.bottom - EDGE - CAPTION - h;
  const y = x + w + NEAR <= edge ? (by.top + by.bottom - h) / 2 : under <= lowest ? under : by.top - CLEAR - CAPTION - h;
  return {
    x,
    y: Math.max(within.top + EDGE, Math.min(y, lowest)),
  };
}

/** How far through its way out (0 to 1, in time) a page `w` by `h` going `dx`, `dy` is clear of where it lay; 1 if it never is. */
export function clearAt(dx: number, dy: number, w: number, h: number): number {
  const far = Math.min(w / Math.abs(dx), h / Math.abs(dy));
  for (let t = 0; t < 1; t += 0.02) if (ease(t) >= far) return t;
  return 1;
}

/**
 * The pile grows a little and settles, over as long as a page takes to leave it or come home. Only the sheets lying in it:
 * those on the move are left alone. Each turns and grows about its own bottom left corner, so each is also moved to keep
 * the pile's middle where it is, on top of how it lies. One still going does for the pages that set off during it.
 */
function swell(pile: HTMLElement, running: Map<HTMLElement, Animation[]>) {
  const duration = time('--t-page');
  if (!duration || [...running.values()].flat().some((a) => a.playState === 'running')) return;
  const easing = token('--ease');
  const lying = [...pile.querySelectorAll<HTMLElement>('.rc-page:not([data-out])')].filter((el) => !el.getAnimations().some((a) => a instanceof CSSTransition && a.transitionProperty === 'translate'));
  const sizes = lying.map((el) => ({ w: el.offsetWidth, h: el.offsetHeight }));
  running.clear();
  lying.forEach((el, i) => {
    const { w, h } = sizes[i]!;
    const steps = [0, SWELL, 0];
    running.set(el, [
      el.animate(steps.map((by) => ({ scale: String(1 + by), easing })), { duration }),
      el.animate(steps.map((by) => ({ translate: `${(-w * by) / 2}px ${(h * by) / 2}px`, easing })), { duration, composite: 'add' }),
    ]);
  });
  followThumbs(pile, duration + 50);
}

/** One draft's page, and its number and name, which go with it. */
interface Reacher {
  sheet: HTMLElement;
  caption: HTMLElement;
  /** What it is pointed at for; null, and it belongs in the pile. */
  want: HTMLElement | null;
  /** Where it was last sent; null, home. */
  spot: { x: number; y: number } | null;
  /** On its way until this has run. */
  busy: number;
  /** Changes what it lies over, part of the way. */
  lift: number;
}

/** `on`: the pages are the pile's to send (the fold has gone over). */
export function useReach(record: RefObject<HTMLElement | null>, pile: RefObject<HTMLElement | null>, scroller: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    const r = record.current;
    const p = pile.current;
    const s = scroller.current;
    if (!on || !r || !p || !s) return;
    /** What is pointed at, and whether the keyboard did it. */
    let next: HTMLElement | null = null;
    let byKeys = false;
    /** The table is scrolling: what passes under the pointer isn't pointed at. */
    let scrolling = false;
    let still = 0;
    let timer = 0;
    /** The last page out lies over the others that are. */
    let top = 0;
    const swells = new Map<HTMLElement, Animation[]>();
    const reachers = new Map<string, Reacher>();

    const reacherOf = (id: string): Reacher | null => {
      const known = reachers.get(id);
      if (known) return known;
      const sheet = p.querySelector<HTMLElement>(`.rc-page[data-draft="${id}"]`);
      const caption = p.querySelector<HTMLElement>(`.rc-caption[data-draft="${id}"]`);
      if (!sheet || !caption) return null;
      const made: Reacher = { sheet, caption, want: null, spot: null, busy: 0, lift: 0 };
      reachers.set(id, made);
      return made;
    };
    const each = (m: Reacher, f: (el: HTMLElement) => void) => [m.sheet, m.caption].forEach(f);
    const over = (m: Reacher, z: string) => each(m, (el) => (el.style.zIndex = z));
    /** On its way for `ms`; then on to whatever is wanted of it by that time. */
    const wait = (m: Reacher, ms: number) => {
      m.busy = window.setTimeout(() => {
        m.busy = 0;
        send(m);
      }, ms);
    };

    /** Sends a page where it is wanted, unless it is there or still on its way somewhere. */
    const send = (m: Reacher) => {
      if (m.busy) return;
      if (m.want && 'flying' in p.dataset) return wait(m, AGAIN);
      const by = m.want?.isConnected ? m.want : null;
      const ms = time('--t-page');
      const w = m.sheet.offsetWidth;
      const h = m.sheet.offsetHeight;
      if (!by) {
        const { spot } = m;
        if (!spot) return;
        m.spot = null;
        each(m, (el) => {
          delete el.dataset.out;
          el.style.removeProperty('translate');
        });
        m.sheet.style.removeProperty('rotate');
        // Back to its place among the sheets as it reaches them (its way out, backwards).
        clearTimeout(m.lift);
        m.lift = window.setTimeout(() => over(m, ''), ms * (1 - clearAt(spot.x, spot.y, w, h)));
        swell(p, swells);
        return wait(m, ms);
      }
      const from = p.getBoundingClientRect();
      const at = beside(by.getBoundingClientRect(), (by.closest('.clause-history') ?? by).getBoundingClientRect().left, w, h, s.getBoundingClientRect());
      const spot = { x: Math.round(at.x - from.left), y: Math.round(at.y + h - from.bottom) };
      const lying = !m.spot;
      if (m.spot && Math.abs(spot.x - m.spot.x) <= 1 && Math.abs(spot.y - m.spot.y) <= 1) return;
      m.spot = spot;
      p.dataset.reaching = '';
      each(m, (el) => {
        el.dataset.out = '';
        el.style.translate = `${spot.x}px ${spot.y}px`;
      });
      m.sheet.style.rotate = '0deg';
      // It leaves from under the sheets over it; clear of them, it goes over any page still out.
      clearTimeout(m.lift);
      m.lift = window.setTimeout(() => over(m, String(++top)), lying ? ms * clearAt(spot.x, spot.y, w, h) : 0);
      if (lying) swell(p, swells);
      wait(m, ms && ms + NAME_AFTER);
    };

    /** Every page not pointed at any more goes home, once it has got to where it was going. */
    const letGo = () => {
      for (const m of reachers.values()) {
        if (!m.want || m.want === next) continue;
        m.want = null;
        send(m);
      }
    };
    const point = (el: HTMLElement | null) => {
      if (el === next) return;
      next = el;
      clearTimeout(timer);
      timer = window.setTimeout(letGo, LINGER);
      const m = el?.dataset.draftRef ? reacherOf(el.dataset.draftRef) : null;
      if (!m) return;
      m.want = el;
      send(m);
    };

    const named = (e: Event) => (e.target as Element).closest<HTMLElement>('[data-draft-ref]');
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || scrolling) return;
      const el = named(e);
      // The pointer lying on the table doesn't take back a page the keyboard brought.
      if (!el && byKeys) return;
      byKeys = false;
      point(el);
    };
    const onLeave = () => !byKeys && point(null);
    const onFocus = (e: FocusEvent) => {
      const el = named(e);
      if (!el || !(e.target as Element).matches(':focus-visible')) return;
      byKeys = true;
      point(el);
    };
    const onBlur = () => {
      if (!byKeys) return;
      byKeys = false;
      point(null);
    };
    // The table moves under the pointer: the page goes home, and once it is still, comes again for what has stopped there.
    // One brought by the keyboard, which scrolls the table itself, goes to where its line comes to rest.
    const onScroll = () => {
      scrolling = true;
      clearTimeout(still);
      if (!byKeys) {
        next = null;
        letGo();
      }
      still = window.setTimeout(() => {
        scrolling = false;
        if (!byKeys) return point(r.querySelector<HTMLElement>('[data-draft-ref]:hover'));
        letGo();
        for (const m of reachers.values()) send(m);
      }, LINGER);
    };
    r.addEventListener('pointerover', onOver);
    r.addEventListener('pointerleave', onLeave);
    r.addEventListener('focusin', onFocus);
    r.addEventListener('focusout', onBlur);
    s.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      clearTimeout(timer);
      clearTimeout(still);
      r.removeEventListener('pointerover', onOver);
      r.removeEventListener('pointerleave', onLeave);
      r.removeEventListener('focusin', onFocus);
      r.removeEventListener('focusout', onBlur);
      s.removeEventListener('scroll', onScroll);
      // The fold is going back: the sheets are the flight's now.
      delete p.dataset.reaching;
      for (const list of swells.values()) list.forEach((a) => a.cancel());
      for (const m of reachers.values()) {
        clearTimeout(m.busy);
        clearTimeout(m.lift);
        each(m, (el) => {
          delete el.dataset.out;
          for (const prop of ['translate', 'rotate', 'z-index']) el.style.removeProperty(prop);
        });
      }
    };
  }, [record, pile, scroller, on]);
}
