// Pages that fly (design system §6, "A carried thing"): Compare → Review, the two draft pages, side by side, gather
// into the review's stack (or lie side by side on a wide screen); Stack ⇄ Side by side, the stack's two top pages
// move apart into place, and back. A view transition: the browser moves each page from where it was to where the new
// view draws it, turning it as it goes, and blends the old look into the new one on the way, so the pages are never
// swapped for others when they land. The pages are named for it while `.page-flight` is on <html> (app.css "Pages
// that fly"). Straight there without the API or under reduce-motion.

import { flushSync } from 'react-dom';
import { clearThumbs, followFlight } from './workspace/thumbBlur.ts';

/**
 * Runs `update`, the state change that switches views, with the draft pages flying between them. `update` is told
 * whether they fly, so the review can hold its scroll until they've landed. Resolves once they have; null if there
 * was no flight.
 */
export function flyPages(update: (flying: boolean) => void): Promise<void> | null {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update(false);
    return null;
  }
  const root = document.documentElement;
  root.classList.add('page-flight');
  clearThumbs();
  // Rendered at once: the pages scale and paginate in layout effects, so the new view is complete for its capture.
  const t = document.startViewTransition(() => flushSync(() => update(true)));
  // They smear as they go, as every page that flies does.
  t.ready.then(() => followFlight(t), () => {});
  return t.finished.finally(() => root.classList.remove('page-flight'));
}
