// A draft or a project deleted (owner, 2026-12-23): it grows a little as it rises, blurs and fades away, and the others
// shift over into the room it leaves.
import { flushSync } from 'react-dom';
import { time, token } from '../../motion.ts';

/** How far into the exit the others set off, so what goes is seen to go first. */
const FOLLOW = 0.4;
/** Until the dialog that asked is all but gone (Modal.tsx), or the exit would be under it. */
const wait = () => time('--t-out');

/** The deleted thing's way out. No blur where the screen can't draw it fast enough (app.css `.lite`). */
function goOut(el: HTMLElement) {
  const lite = document.documentElement.classList.contains('lite');
  return el.animate(
    [
      { opacity: 1, translate: '0 0', scale: '1', ...(!lite && { filter: 'blur(0px)' }) },
      { opacity: 0, translate: '0 -32px', scale: '1.12', ...(!lite && { filter: 'blur(14px)' }) },
    ],
    { duration: time('--t'), delay: wait(), easing: token('--ease'), fill: 'both' },
  );
}

/** A copy of something just taken off the page, back where it was, for its way out. `over` holds it: outside what the
 *  others are laid out in, so it takes no room there. */
function copyOf(el: HTMLElement, box: DOMRect, over: HTMLElement): HTMLElement {
  const copy = el.cloneNode(true) as HTMLElement;
  copy.classList.add('departing');
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.removeAttribute('data-draft');
  for (const named of copy.querySelectorAll('[id]')) named.removeAttribute('id');
  copy.style.width = `${box.width}px`;
  over.append(copy);
  // Where that puts it depends on what holds it.
  const at = copy.getBoundingClientRect();
  copy.style.left = `${box.left - at.left}px`;
  copy.style.top = `${box.top - at.top}px`;
  return copy;
}

/** Makes the change `update` does, which takes something out of `list` (the Table's row, the Shelf's projects): what is
 *  gone from it goes out, and the rest glide from where they were to where they are now. */
export function closeUp(list: HTMLElement | null, update: () => void) {
  if (!list?.parentElement || !time('--t-move')) return update();
  const were = new Map([...list.children].map((el) => [el as HTMLElement, el.getBoundingClientRect()]));
  flushSync(update);
  // The view itself has changed: nothing here to close up.
  if (!list.isConnected) return;
  const exit = time('--t');
  for (const [el, was] of were) {
    if (el.isConnected) continue;
    const copy = copyOf(el, was, list.parentElement);
    // The line between two drafts only fades.
    if (el.matches('.tb-gap')) copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: time('--t-out'), delay: wait(), easing: token('--ease'), fill: 'both' });
    else goOut(copy);
    window.setTimeout(() => copy.remove(), wait() + exit + 40);
  }
  const rest = [...were].filter(([el]) => el.isConnected);
  // Some may still be on their way from the last one: they set off from where they had got to.
  for (const [el] of rest) for (const a of el.getAnimations()) if (a.id === 'close-up') a.cancel();
  for (const [el, was, now] of rest.map(([el, was]) => [el, was, el.getBoundingClientRect()] as const)) {
    const x = was.left - now.left;
    const y = was.top - now.top;
    // With fewer drafts in the row their pages can be larger.
    const size = el.matches('.tb-gap') || !now.width ? 1 : was.width / now.width;
    if (Math.abs(x) < 1 && Math.abs(y) < 1 && Math.abs(size - 1) < 0.005) continue;
    el.animate(
      [
        { translate: `${x}px ${y}px`, scale: String(size), transformOrigin: '0 0' },
        { translate: '0px 0px', scale: '1', transformOrigin: '0 0' },
      ],
      { id: 'close-up', duration: time('--t-move'), delay: wait() + exit * FOLLOW, easing: token('--ease'), fill: 'backwards' },
    );
  }
}

/** For something deleted that takes its whole view with it (a draft on the chooser, a project's only draft): it goes out
 *  where it is, and then `next` changes the view. Nothing can be pressed meanwhile. */
export function goThen(el: HTMLElement | null, next: () => void) {
  const ms = el && time('--t') ? wait() + time('--t') : 0;
  if (!el || !ms) return next();
  goOut(el);
  const page = el.closest<HTMLElement>('.ws');
  if (page) page.inert = true;
  window.setTimeout(() => {
    if (page) page.inert = false;
    next();
  }, ms);
}
