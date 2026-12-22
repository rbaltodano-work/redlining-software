// How much a page's thumbnail smears for how it moved between two frames (thumbBlur.ts draws it). Any transform counts:
// going somewhere is a streak along the way it goes; growing, shrinking and turning move its edges and not its middle, so
// they are a spread, across and down. No DOM here, so tests can feed it places.

/** Where a page is drawn: its middle on screen, its size there (as if not turned), its turn in radians, and how many px on
 * screen one of its own is. */
export interface Place { x: number; y: number; w: number; h: number; turn: number; scale: number }
/** A streak (its whole length, across and down) and a spread (standard deviation, across and down), in the page's own px:
 * a filter is drawn before the page is scaled and turned. */
export interface Smear { dx: number; dy: number; sx: number; sy: number }

export const CLEAR: Smear = { dx: 0, dy: 0, sx: 0, sy: 0 };

/** The streak, in px, is REACH × speed^BEND (px a second). A camera's would be in proportion to the speed, and a page
 * lifting under the pointer (some 50px a second) would show nothing: bent, that lift gets about 0.75px and a flight across
 * the window about 12. (Owner, 2026-12-22: 0.25, up to 56px, was too much; then half of 0.15 and 32px.) */
const REACH = 0.075;
const BEND = 0.6;
/** Never longer than this, so a page still shows what it is as it passes. */
export const LONGEST = 16;
/** The spread for the speed of the edges: a page's points move from not at all in the middle to that at the edge, each
 * smeared to its own length, so 1/√3 of the edge's streak, whose own spread is 1/√12 of its length. */
const SPREAD = 1 / 6;
/** Never more than this, for a thumbnail growing into a whole page. */
export const WIDEST = 2.5;
/** Less than this is too little to see. */
const LEAST = { streak: 0.4, spread: 0.1 };

const streak = (speed: number) => Math.min(LONGEST, REACH * speed ** BEND);
const spread = (speed: number) => Math.min(WIDEST, SPREAD * REACH * speed ** BEND);
/** In steps of an eighth of a px: smooth to the eye, and the same value isn't written twice. */
const step = (v: number) => Math.round(v * 8) / 8 || 0;

/** The smear for having gone from `a` to `b` in `dt` ms. */
export function smearOf(a: Place, b: Place, dt: number): Smear {
  if (!(dt > 0) || !(b.scale > 0) || !(a.w > 0)) return CLEAR;
  const s = dt / 1000;
  const vx = (b.x - a.x) / s;
  const vy = (b.y - a.y) / s;
  const speed = Math.hypot(vx, vy);
  let along = streak(speed);
  if (along < LEAST.streak) along = 0;
  // By its width alone: Write's sheet opens downwards as it grows, which doesn't stretch what is on it.
  const growing = Math.abs(b.w / a.w - 1) / s;
  const turning = Math.abs(b.turn - a.turn) / s;
  const across = spread((growing * b.w + turning * b.h) / 2);
  const down = spread((growing * b.h + turning * b.w) / 2);
  const seen = Math.max(across, down) >= LEAST.spread;
  const cos = Math.cos(-b.turn);
  const sin = Math.sin(-b.turn);
  const ux = speed && (along * vx) / speed / b.scale;
  const uy = speed && (along * vy) / speed / b.scale;
  return {
    dx: step(ux * cos - uy * sin),
    dy: step(ux * sin + uy * cos),
    sx: seen ? step(across / b.scale) : 0,
    sy: seen ? step(down / b.scale) : 0,
  };
}

/** Part of the way (0 to 1) from `a` to `b`. */
export function between(a: Place, b: Place, t: number): Place {
  const mix = (k: keyof Place) => a[k] + (b[k] - a[k]) * t;
  return { x: mix('x'), y: mix('y'), w: mix('w'), h: mix('h'), turn: mix('turn'), scale: mix('scale') };
}

export const isClear = (m: Smear) => !m.dx && !m.dy && !m.sx && !m.sy;
