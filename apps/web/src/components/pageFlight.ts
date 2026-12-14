// Pages that fly (design system §6, "A carried thing"). Compare → Review: the two draft pages, side by side, gather
// into the review's stack as they land, the revised page on top. Stack → Side by side: the stack's two top pages fly apart to where each draft's
// first page sits. Copies of the pages are taken before the old view goes, laid over the window, and moved, turned
// and scaled onto the new pages while those wait, hidden; then the real pages show and the copies fade. Under
// reduce-motion there's no flight.

import type { DocView, Slot } from '../model.ts';

interface Carried {
  slot: Slot;
  node: HTMLElement;
  /** The page unturned: its size, placed on the centre of where it shows. */
  rect: { left: number; top: number; width: number; height: number };
  /** Its turn, in degrees (the page beneath in the stack is turned). */
  turn: number;
  z: number;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The turn of an element, in degrees, from its own transform. */
function turnOf(el: Element): number {
  const t = getComputedStyle(el).transform;
  const m = new DOMMatrix(t === 'none' ? undefined : t);
  return (Math.atan2(m.b, m.a) * 180) / Math.PI;
}

/**
 * Where a page is, unturned: its own size, placed on the centre of its bounding box (a turned box is centred on the
 * page). `size` is the page's untransformed size, `turned` the element carrying the turn.
 */
function place(box: DOMRect, size: { width: number; height: number }, turned: Element) {
  return {
    rect: { left: box.left + box.width / 2 - size.width / 2, top: box.top + box.height / 2 - size.height / 2, ...size },
    turn: turnOf(turned),
  };
}

const onScreen = (box: DOMRect) => box.width > 0 && box.bottom > 0 && box.top < innerHeight;

/** Copies of the filled draft pages on the Compare page, or null if they aren't both on screen. */
export function captureDraftPages(): Carried[] | null {
  if (reduced()) return null;
  const carried: Carried[] = [];
  for (const slot of ['original', 'revised'] as const) {
    const el = document.querySelector<HTMLElement>(`.draft-page.filled[data-slot="${slot}"]`);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    if (!onScreen(box)) return null;
    const card = el.closest<HTMLElement>('.draft-card') ?? el;
    const node = el.cloneNode(true) as HTMLElement;
    node.querySelector('input')?.remove();
    carried.push({ slot, node, ...place(box, { width: el.offsetWidth, height: el.offsetHeight }, card), z: slot === 'revised' ? 1 : 0 });
  }
  // The revised page lands on top, so it flies on top.
  return carried.sort((a, b) => a.z - b.z);
}

/** Copies of the review stack's two top pages: the original's beneath, the revised draft's first page on top. */
export function captureStack(): Carried[] | null {
  if (reduced()) return null;
  const under = document.querySelector<HTMLElement>('.review .stack-under');
  const top = document.querySelector<HTMLElement>('.review .stack .page-slot');
  if (!under || !top) return null;
  const ub = under.getBoundingClientRect();
  const tb = top.getBoundingClientRect();
  if (!onScreen(ub) || !onScreen(tb)) return null;
  const copy = (el: HTMLElement) => {
    const node = el.cloneNode(true) as HTMLElement;
    node.classList.add('page-flight-copy');
    return node;
  };
  return [
    { slot: 'original', node: copy(under), ...place(ub, { width: under.offsetWidth, height: under.offsetHeight }, under), z: 0 },
    { slot: 'revised', node: copy(top), ...place(tb, { width: top.offsetWidth, height: top.offsetHeight }, top), z: 1 },
  ];
}

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

function ms(token: string, fallback: number): number {
  const v = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(token));
  return Number.isFinite(v) ? v : fallback;
}

type Target = { rect: { left: number; top: number; width: number; height: number }; turn: number };

/** The pages to land on, by draft, once the new view has drawn them; waits up to about a second. */
function findTargets(view: DocView): Record<Slot, Target> | null {
  if (view === 'side') {
    const pages = Array.from(document.querySelectorAll<HTMLElement>('.review .viewer:not(.stack) .doc-desk'))
      .map((d) => d.querySelector<HTMLElement>('.page-slot'))
      .filter((p): p is HTMLElement => !!p);
    if (pages.length !== 2) return null;
    const [a, b] = pages as [HTMLElement, HTMLElement];
    return { original: { rect: a.getBoundingClientRect(), turn: 0 }, revised: { rect: b.getBoundingClientRect(), turn: 0 } };
  }
  const under = document.querySelector<HTMLElement>('.review .stack-under');
  const top = document.querySelector<HTMLElement>('.review .stack .page-slot');
  if (!under || !top) return null;
  return {
    original: place(under.getBoundingClientRect(), { width: under.offsetWidth, height: under.offsetHeight }, under),
    revised: { rect: top.getBoundingClientRect(), turn: 0 },
  };
}

async function targets(view: DocView): Promise<Record<Slot, Target> | null> {
  for (let i = 0; i < 60; i++) {
    if (findTargets(view)) {
      await frame(); // one more frame, so the pages' scale has settled
      return findTargets(view);
    }
    await frame();
  }
  return null;
}

/** Hides the review's pages before it first renders, so they never show before the copies land. */
export function beginFlight(): void {
  document.documentElement.classList.add('page-flight');
}

/**
 * Flies the carried pages onto the review. Call right after switching to the review screen. `.page-flight` on
 * <html> keeps the review's pages hidden (and still) until the copies have landed.
 */
export async function flyToReview(carried: Carried[], view: DocView): Promise<void> {
  const root = document.documentElement;
  root.classList.add('page-flight');
  const layer = document.createElement('div');
  layer.className = 'page-flight-layer';
  layer.setAttribute('aria-hidden', 'true');
  for (const c of carried) {
    Object.assign(c.node.style, { left: `${c.rect.left}px`, top: `${c.rect.top}px`, width: `${c.rect.width}px`, height: `${c.rect.height}px`, transform: `rotate(${c.turn}deg)` });
    c.node.classList.add('page-flight-page');
    layer.append(c.node);
  }
  document.body.append(layer);

  try {
    const to = await targets(view);
    if (!to) return;
    const duration = ms('--t-flight', 560);
    const ease = 'cubic-bezier(0.55, 0, 0.17, 1)';
    const flights = carried.map((c, i) => {
      const { rect: target, turn } = to[c.slot];
      // Centre to centre, turning to the new page's turn as it goes.
      const dx = target.left + target.width / 2 - (c.rect.left + c.rect.width / 2);
      const dy = target.top + target.height / 2 - (c.rect.top + c.rect.height / 2);
      const s = target.width / c.rect.width;
      return c.node.animate(
        [
          { transform: `translate(0, 0) rotate(${c.turn}deg) scale(1)` },
          { transform: `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(${s})` },
        ],
        // The page on top leaves a beat after the one beneath, so they read as two.
        { duration, delay: i * 60, easing: ease, fill: 'forwards' },
      ).finished;
    });
    await Promise.all(flights);
  } finally {
    // The real pages show under the copies, then the copies fade away.
    root.classList.remove('page-flight');
    const out = layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms('--t-fast', 220), easing: 'ease-out', fill: 'forwards' });
    await out.finished.catch(() => {});
    layer.remove();
  }
}
