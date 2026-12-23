// Pages that fly (design system §6, "A carried thing"): in Compare, the thumbnail of the draft compared with grows into
// its pages beside the draft being read, and shrinks back into the thumbnail. A view transition: the browser moves each
// page from where it was to where the new view draws it, and blends the old look into the new one on the way, so the
// pages are never swapped for others when they land. Of each draft it is the page being read that flies, marked
// `data-fly`, and named for it while `.page-flight` is on <html> (app.css "Pages that fly"). Straight there without the
// API or under reduce-motion.

import { flushSync } from 'react-dom';
import { pageInView } from './Pages.tsx';
import { clearThumbs, followFlight } from './workspace/thumbBlur.ts';

/**
 * Marks the page of each draft that flies, in the view that is up: the thumbnail, or the page being read. `was`: which page
 * of the draft being read that was in the view before. The same one flies on if any of it is in view, though another may
 * show more of itself now, so that it and the pages round it all go from where they were. Returns which it is.
 */
function markFlying(was = -1): number {
  unmarkFlying();
  const panes = [...document.querySelectorAll('.review .viewer > .doc-pane')];
  const revised = panes.at(-1);
  const slots = [...(revised?.querySelectorAll<HTMLElement>('.page-slot') ?? [])];
  const same = slots[was];
  const seen = same?.getBoundingClientRect();
  const desk = same?.closest('.doc-desk')?.getBoundingClientRect();
  const still = seen && desk && seen.bottom > Math.max(0, desk.top) && seen.top < Math.min(innerHeight, desk.bottom);
  const page = still ? same : revised && pageInView(revised)?.parentElement;
  if (page) page.dataset.fly = 'revised';
  const other = document.querySelector<HTMLElement>('.review .against-thumb') ?? (panes.length > 1 ? pageInView(panes[0]!)?.parentElement : null);
  if (other) other.dataset.fly = 'original';
  if (page) markBeside(page, 'revised');
  if (other?.matches('.page-slot')) markBeside(other, 'original');
  return page ? slots.indexOf(page) : -1;
}
function unmarkFlying() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-fly]')) delete el.dataset.fly;
  for (const el of document.querySelectorAll<HTMLElement>('[data-fly-beside]')) {
    el.style.removeProperty('view-transition-name');
    el.style.removeProperty('view-transition-class');
    delete el.dataset.flyBeside;
  }
}

/** How many pages either side of the one that flies are named: those further off are never seen. */
const BESIDE = 2;

/**
 * The pages above and below the one that flies, each named by how far off it is. The draft being read has them in both
 * views, so they go along with its page (one that is only in one of them comes or goes as the other draft's do). The other draft has them only side by side: there they come in from the top and
 * bottom of the screen, and go back out that way (owner, 2026-12-23; as opened from the Record, zoom.ts besideFront), each
 * side as far as it takes to be out of sight.
 */
function markBeside(front: HTMLElement, draft: 'original' | 'revised') {
  const pages = [...(front.closest('.paged')?.querySelectorAll<HTMLElement>('.page-slot') ?? [])];
  const desk = front.closest('.doc-desk')?.getBoundingClientRect();
  if (!desk) return;
  const at = pages.indexOf(front);
  const top = Math.max(0, desk.top);
  const bottom = Math.min(innerHeight, desk.bottom);
  const root = document.documentElement.style;
  let above = parseFloat(root.getPropertyValue('--vt-above')) || 0;
  let below = parseFloat(root.getPropertyValue('--vt-below')) || 0;
  pages.forEach((page, i) => {
    const off = i - at;
    if (!off || Math.abs(off) > BESIDE) return;
    const r = page.getBoundingClientRect();
    const out = r.bottom <= top || r.top >= bottom;
    if (draft === 'original' && out) return;
    if (!out && off < 0) above = Math.max(above, r.bottom - top);
    else if (!out) below = Math.max(below, bottom - r.top);
    page.style.setProperty('view-transition-name', `page-${draft}-${off < 0 ? 'up' : 'down'}-${Math.abs(off)}`);
    page.style.setProperty('view-transition-class', draft === 'revised' ? `fly-along ${off < 0 ? 'along-above' : 'along-below'}` : `fly-in ${off < 0 ? 'fly-above' : 'fly-below'}`);
    page.dataset.flyBeside = '';
  });
  root.setProperty('--vt-above', `${Math.ceil(above)}px`);
  root.setProperty('--vt-below', `${Math.ceil(below)}px`);
}

/** The flight that is on: one begun before the last had landed keeps its names when that one is through. */
let latest = 0;

/**
 * Runs `update`, the state change that switches views, with the draft pages flying between them. `update` is told
 * whether they fly, so the review can hold its scroll until they've landed. Resolves once they have; null if there
 * was no flight. `quick`: on the way to somewhere else, so in less time (app.css `.page-flight-quick`).
 */
export function flyPages(update: (flying: boolean) => void, quick = false): Promise<void> | null {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update(false);
    return null;
  }
  const root = document.documentElement;
  const id = ++latest;
  root.classList.add('page-flight');
  root.classList.toggle('page-flight-quick', quick);
  root.classList.toggle('page-flight-back', !document.querySelector('.review .against-thumb'));
  // As far as it takes in either view.
  root.style.removeProperty('--vt-above');
  root.style.removeProperty('--vt-below');
  const page = markFlying();
  clearThumbs();
  // Rendered at once: the pages scale and paginate in layout effects, so the new view is complete for its capture.
  const t = document.startViewTransition(() => {
    flushSync(() => update(true));
    markFlying(page);
  });
  // They smear as they go, as every page that flies does.
  t.ready.then(() => followFlight(t), () => {});
  return t.finished.finally(() => {
    if (id !== latest) return;
    root.classList.remove('page-flight', 'page-flight-quick', 'page-flight-back');
    root.style.removeProperty('--vt-above');
    root.style.removeProperty('--vt-below');
    unmarkFlying();
  });
}
