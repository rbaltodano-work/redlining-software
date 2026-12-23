// From one of the Record's views to another (All changes, To read, Our points, Figures): the clauses in both glide from
// where they were to where they go, and what only one of them has goes out, then the other's comes in. One going to the
// other column, or that says something else there, goes as its number and name alone, its text fading out before and in
// again as it lands: whole, they are paragraphs crossing over each other. A clause is told by its `data-clause`. The new view is drawn at once, with a copy of the old one over it that fades; so a click never
// waits, and a second one mid-way sets off from wherever things have got to.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { time, token } from '../../motion.ts';

interface Before {
  /** Where each clause was on the screen, and what it said. */
  clauses: Map<string, { box: DOMRect; html: string }>;
  top: number;
  copy: HTMLElement;
}

/** Between one part coming in and the next (ms), for the first few; the rest come with the last of those. */
const APART = 25;
const FEW = 6;
/** How far into its glide a clause's text starts coming back. */
const LANDING = 0.45;
/** A clause this share of a screen past its edge still glides; from or to further off it would only streak by. */
const NEAR = 0.25;

const clausesIn = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('[data-clause]')];
const near = (b: DOMRect) => b.bottom > -innerHeight * NEAR && b.top < innerHeight * (1 + NEAR);
/** A clause's number and name, which stay as they are, and what is under them. */
const under = (item: HTMLElement) => [...item.children].filter((c) => !c.matches('.po-num, h5')) as HTMLElement[];

/** `ref` goes on what holds the view. Returns what to call just before another view is chosen. */
export function useRegroup(ref: RefObject<HTMLElement | null>, view: string): () => void {
  const before = useRef<Before | null>(null);
  const stop = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const was = before.current;
    before.current = null;
    if (was && ref.current) stop.current = regroup(ref.current, was);
  }, [ref, view]);
  useLayoutEffect(() => () => stop.current?.(), []);

  return () => {
    const el = ref.current;
    // No motion wanted: the durations are 0 (tokens.css).
    if (!el || !time('--t-flight')) return;
    // Where they are now, on the way included; then whatever is still going ends.
    const boxes = new Map(clausesIn(el).filter((c) => !c.closest('.rc-was')).map((c) => [c, c.getBoundingClientRect()]));
    stop.current?.();
    const clauses: Before['clauses'] = new Map();
    // Two points on one clause: the first stands for it.
    for (const [c, box] of boxes) if (!clauses.has(c.dataset.clause!)) clauses.set(c.dataset.clause!, { box, html: c.innerHTML });
    before.current = { clauses, top: el.getBoundingClientRect().top, copy: el.cloneNode(true) as HTMLElement };
  };
}

function regroup(el: HTMLElement, { clauses, top, copy }: Before): () => void {
  const out = time('--t-out');
  const page = time('--t-page');
  const flight = time('--t-flight');
  const easing = token('--ease');
  const going: Animation[] = [];
  const play = (on: Element, frames: Keyframe[], duration: number, delay = 0) => {
    const a = on.animate(frames, { duration, delay, easing, fill: 'backwards' });
    going.push(a);
    return a;
  };

  const now = clausesIn(el);
  const boxes = new Map(now.map((c) => [c, c.getBoundingClientRect()]));

  copy.className = 'rc-was';
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  copy.style.top = `${top - el.getBoundingClientRect().top}px`;
  copy.querySelectorAll('[data-draft-ref]').forEach((d) => d.removeAttribute('data-draft-ref'));
  el.append(copy);
  const copies = new Map<string, HTMLElement>();
  for (const c of clausesIn(copy)) if (!copies.has(c.dataset.clause!)) copies.set(c.dataset.clause!, c);

  const glided = new Set<HTMLElement>();
  for (const [c, box] of boxes) {
    const key = c.dataset.clause!;
    const was = clauses.get(key);
    const old = copies.get(key);
    if (!was || !old || !near(was.box) || !near(box)) continue;
    copies.delete(key);
    glided.add(c);
    play(c, [{ translate: `${was.box.left - box.left}px ${was.box.top - box.top}px` }, { translate: '0px 0px' }], flight);
    // The same in both, line for line, and only going up or down: it goes whole.
    if (was.html === c.innerHTML && Math.abs(was.box.width - box.width) < 1 && Math.abs(was.box.left - box.left) < 1) {
      old.style.visibility = 'hidden';
      continue;
    }
    for (const part of old.children) if (part.matches('.po-num, h5')) (part as HTMLElement).style.visibility = 'hidden';
    for (const part of under(c)) play(part, [{ opacity: 0 }, { opacity: 1 }], page, flight * LANDING);
    const at = old.getBoundingClientRect();
    play(
      old,
      [{ translate: `${was.box.left - at.left}px ${was.box.top - at.top}px` }, { translate: `${box.left - at.left}px ${box.top - at.top}px` }],
      flight,
    );
  }

  // What is only in this view, once the last one's is out.
  let nth = 0;
  for (const part of el.querySelectorAll<HTMLElement>('.po-group > h4, .po-item, .rc-foot')) {
    if (glided.has(part) || copy.contains(part)) continue;
    const box = part.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight) continue;
    play(part, [{ opacity: 0, translate: '0px 10px' }, { opacity: 1, translate: '0px 0px' }], page, out + Math.min(nth++, FEW) * APART);
  }
  for (const group of el.querySelectorAll(':scope > .po > .po-group')) play(group, [{ borderTopColor: 'transparent' }, {}], page, out);

  const fade = play(copy, [{ opacity: 1 }, { opacity: 0 }], out);
  fade.effect!.updateTiming({ fill: 'both' });
  fade.onfinish = () => copy.remove();
  return () => {
    going.forEach((a) => a.cancel());
    copy.remove();
  };
}
