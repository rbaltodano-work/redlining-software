// The widths the layout changes at (docs/decisions.md, "Phone"). The CSS repeats these numbers in its @media rules,
// since plain CSS can't read them from here; keep the two in step.
//
//   phone    up to 599px   a phone held upright: one column, the draft's text runs the screen's width
//   tablet   600–1000px    the panel above the page, the page drawn as a page
//   desktop  over 1000px   the panel beside the page
import { useSyncExternalStore } from 'react';

export const PHONE_MAX = 599;
export const PHONE_QUERY = `(max-width: ${PHONE_MAX}px)`;

const phoneList = typeof window === 'undefined' ? null : window.matchMedia(PHONE_QUERY);
const subscribe = (then: () => void) => {
  phoneList?.addEventListener('change', then);
  return () => phoneList?.removeEventListener('change', then);
};

/** Whether the window is phone-width, read once (in a handler or effect); usePhone to render by it. */
export const isPhone = () => phoneList?.matches ?? false;

/**
 * On a phone the panel sits above the page and the screen scrolls past it, so a change or clause opened from the
 * panel (or the bar along the foot) would move a page that may be out of sight: bring the page up to fill the screen
 * first. Elsewhere the page is always in sight and nothing moves.
 */
export function showPageOnPhone(page: Element | null | undefined) {
  if (!page || !phoneList?.matches) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The screen's own scroller, moved with scrollTo: scrollIntoView's glide is cut short when the page's desk starts
  // its own glide to the change a moment later.
  let screen = page.parentElement;
  while (screen && !/(auto|scroll)/.test(getComputedStyle(screen).overflowY)) screen = screen.parentElement;
  if (!screen) return;
  const top = screen.scrollTop + page.getBoundingClientRect().top - screen.getBoundingClientRect().top;
  if (Math.abs(top - screen.scrollTop) > 1) screen.scrollTo({ top, behavior: still ? 'auto' : 'smooth' });
}

/** Up to here the panel is above the page and there is no room beside it. */
const narrowList = typeof window === 'undefined' ? null : window.matchMedia('(max-width: 1000px)');
const subscribeNarrow = (then: () => void) => {
  narrowList?.addEventListener('change', then);
  return () => narrowList?.removeEventListener('change', then);
};
/** Whether the window is a tablet's width or less now, following it as it changes. */
export function useNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, () => narrowList?.matches ?? false, () => false);
}

/** Whether the window is phone-width now; follows it as it changes (a phone turned, a window resized). */
export function usePhone(): boolean {
  return useSyncExternalStore(subscribe, () => phoneList?.matches ?? false, () => false);
}
