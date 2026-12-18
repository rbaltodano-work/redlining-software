// A spring for things that move as if carried: they take a moment to get going, keep their speed when sent somewhere
// new mid-way, and run a little past where they're going before settling back. The chooser's drafts ride on one as they
// slide sideways, and its dots' card follows the pointer on two.

/** Stiffness and damping per unit mass: settles in about 400ms, running about 2% past its mark first. */
const STIFFNESS = 170;
const DAMPING = 20;
/** Steps of this many seconds, however long the frame: the same motion at any frame rate. */
const STEP = 1 / 240;

export interface Spring {
  /** Where it is heading; `jump` puts it there at once, with no speed. */
  to(target: number, jump?: boolean): void;
  /** Where it is now. */
  at(): number;
  stop(): void;
}

/** A spring that calls `apply` with each new position, frame by frame, until it comes to rest, and its speed then
 * (units a second; 0 at rest), for anything that follows how fast it goes, such as a motion blur. */
export function spring(start: number, apply: (x: number, v: number) => void): Spring {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let x = start;
  let v = 0;
  let target = start;
  let raf = 0;
  let last = 0;

  function frame(now: number) {
    // A frame after a long pause (the tab hidden, say) counts as one frame, not a leap.
    let dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    while (dt > 0) {
      const h = Math.min(STEP, dt);
      v += (-STIFFNESS * (x - target) - DAMPING * v) * h;
      x += v * h;
      dt -= h;
    }
    if (Math.abs(x - target) < 0.05 && Math.abs(v) < 0.05) {
      x = target;
      v = 0;
      raf = 0;
    } else raf = requestAnimationFrame(frame);
    apply(x, v);
  }

  apply(x, 0);
  return {
    to(t, jump) {
      target = t;
      if (jump || reduce) {
        cancelAnimationFrame(raf);
        raf = 0;
        x = t;
        v = 0;
        apply(x, 0);
        return;
      }
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    },
    at: () => x,
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
