// Changing lens on the Desk slides the whole lens sideways, the way the switch reads (owner, 2026-12-18): to a lens
// further right, the one on screen goes 20px left as it fades and the next comes in 20px from the right; to one further
// left, the other way. A panel screen's slide (DESIGN.md §6), here for everything on the stage, the page included. The
// lens's own leaving and arriving (its panel's sections, its marks on the page) play inside it as before.
import { leaveMs, type Lens } from '../SidePanel.tsx';

/** The lenses in the order the switch shows them, left to right. */
export const LENS_ORDER: readonly Lens[] = ['triage', 'read', 'compare', 'write'];

const SHIFT = 20;
const OUT = 'lens-out';

/** Which way a change of lens goes: 1 to a lens further right in the switch, -1 to one further left. */
export function lensStep(from: Lens, to: Lens): 1 | -1 {
  return LENS_ORDER.indexOf(to) > LENS_ORDER.indexOf(from) ? 1 : -1;
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** The lens on screen leaves, over the time its own leaving takes (SidePanel's useLeave), and stays gone until it is
 * replaced. A second call while it is leaving does nothing, as useLeave ignores a second request. */
export function slideOut(el: Element | null | undefined, step: 1 | -1) {
  if (!el || reduced() || el.getAnimations().some((a) => a.id === OUT)) return;
  // One keyframe: it leaves from wherever it is, part-way in if it is still arriving.
  const a = el.animate([{ opacity: 0, translate: `${-step * SHIFT}px 0` }], {
    duration: leaveMs(),
    easing: token('--ease-back') || 'ease-in',
    fill: 'forwards',
  });
  a.id = OUT;
}

/** The lens now on screen arrives from the side the switch moved towards. */
export function slideIn(el: Element | null | undefined, step: 1 | -1) {
  if (!el) return;
  // The same element, if it was kept: it must not stay gone.
  for (const a of el.getAnimations()) if (a.id === OUT) a.cancel();
  if (reduced()) return;
  el.animate([{ opacity: 0, translate: `${step * SHIFT}px 0` }, { opacity: 1, translate: '0 0' }], {
    duration: parseFloat(token('--t-panel')) || 360,
    easing: token('--ease') || 'ease-out',
  });
}
