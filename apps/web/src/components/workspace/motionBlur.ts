// Motion blur, a prototype (2026-12-18): a thing moving fast sideways smears along the way it goes, as a camera would
// see it, and comes clear as it slows. CSS `blur()` blurs every way at once, so each thing gets an SVG filter of its own
// blurring along x only, as much as its speed calls for frame by frame. The chooser's drafts use it as they slide
// (Chooser.tsx); a spring (spring.ts) gives the speed.
//
// It costs a repaint of what's blurred every frame it's on. If frames keep running long while it is, it's dropped for
// the rest of the visit, as the scrolling reveal's blur is (useScrollGate.ts): the slide alone is cheap on any machine.
// Off under reduce-motion.

const SVG = 'http://www.w3.org/2000/svg';
/** The blur, in px of standard deviation, for each px a second of speed: the smear a camera's shutter open for 1/120s
 * would see (a streak of speed/120 px, whose spread is about 0.29 of its length). */
const PER_SPEED = 0.29 / 120;
/** Never more than this, so a long jump across the drafts still shows what's passing. */
const MOST = 16;
/** Below this (about 400px a second) it's too little to see: no filter at all, so the spring's settle back past its
 * mark doesn't switch it on again for nothing. */
const LEAST = 1;

let layer: SVGSVGElement | null = null;
let made = 0;
/** Dropped for the rest of the visit, once frames ran long while it was on. */
let dropped = false;

function filters(): SVGSVGElement {
  if (layer?.isConnected) return layer;
  layer = document.createElementNS(SVG, 'svg');
  layer.setAttribute('aria-hidden', 'true');
  layer.setAttribute('width', '0');
  layer.setAttribute('height', '0');
  layer.style.position = 'absolute';
  layer.style.pointerEvents = 'none';
  document.body.append(layer);
  return layer;
}

export interface MotionBlur {
  /** Once a frame, before `set`: times the frame, to tell whether the machine keeps up while blurring. */
  frame(): void;
  /** Blurs `el` along x for a speed of `speed` (px a second, either way); 0 clears it. */
  set(el: Element, speed: number): void;
  /** Clears every element it blurred and removes their filters. */
  dispose(): void;
}

export function motionBlur(): MotionBlur {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const on = new Map<Element, { filter: SVGFilterElement; gauss: SVGFEGaussianBlurElement; at: number }>();

  // The frame check, as useScrollGate's: the shortest frame seen is the display's own pace; of 24 frames timed while
  // blurring, 6 or more running 1.7 times that or longer drop it.
  let best = Infinity;
  let last = 0;
  let counted = 0;
  let long = 0;
  const blurring = () => [...on.values()].some((f) => f.at > 0);

  function clear(el: Element) {
    const f = on.get(el);
    if (!f || f.at === 0) return;
    f.at = 0;
    (el as HTMLElement).style.filter = '';
  }

  return {
    frame() {
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (dropped || dt <= 0 || dt > 250) return;
      best = Math.min(best, Math.max(4, dt));
      if (!blurring()) return;
      counted++;
      if (dt > best * 1.7) long++;
      if (counted >= 24) {
        if (long >= 6) {
          dropped = true;
          for (const el of on.keys()) clear(el);
        }
        counted = long = 0;
      }
    },
    set(el, speed) {
      const amount = Math.min(MOST, Math.abs(speed) * PER_SPEED);
      if (reduce || dropped || amount < LEAST) return clear(el);
      // In steps of a quarter of a px: smooth to the eye, and the same value isn't written twice.
      const at = Math.round(amount * 4) / 4;
      let f = on.get(el);
      if (!f) {
        const filter = document.createElementNS(SVG, 'filter');
        filter.id = `motion-blur-${++made}`;
        // The filter's own default room, a tenth of the width either side, holds the smear (about three times its
        // spread past each edge) for anything 480px wide or more, as a draft's screen is.
        filter.setAttribute('color-interpolation-filters', 'sRGB');
        const gauss = document.createElementNS(SVG, 'feGaussianBlur');
        gauss.setAttribute('edgeMode', 'none');
        filter.append(gauss);
        filters().append(filter);
        on.set(el, (f = { filter, gauss, at: 0 }));
      }
      if (f.at === at) return;
      f.gauss.setAttribute('stdDeviation', `${at} 0`);
      if (f.at === 0) (el as HTMLElement).style.filter = `url(#${f.filter.id})`;
      f.at = at;
    },
    dispose() {
      for (const [el, f] of on) {
        (el as HTMLElement).style.filter = '';
        f.filter.remove();
      }
      on.clear();
    },
  };
}
