// Tells whether an effect that costs a repaint every frame is more than the machine can keep up with, from how long
// frames run while it is on. No DOM here, so tests can feed it frames.

/** Of this many frames timed while the effect is on... */
const WINDOW = 24;
/** ...how many running long say the machine can't keep up. */
const TOO_MANY = 6;
/** On a slow machine a movement is over in fewer frames than that: this many, late by this much together (ms), say so too... */
const FEW = 3;
const LATE_MS = 200;
/** ...no one frame counting for more than this, so a view that is slow to open isn't blamed on the effect. */
const LATE_MOST = 100;
/** A frame counts as long past this many ms (under 40 a second), whatever the display's pace: on a 120Hz display an
 * effect running at 60 still looks smooth... */
const LONG_MS = 25;
/** ...and past this many times the pace without the effect, so a display or machine that is slow anyway isn't blamed
 * on it... */
const LONG_TIMES = 1.7;
/** ...unless it is slower than this (ms): then it has nothing to spare for effects. */
const SLOW_MS = 45;
/** Frames without the effect kept to tell that pace from. */
const PACE_KEPT = 60;
/** Longer than this is a pause, not a frame: between two runs of the effect, or (the tab hidden, say) in one. */
const IDLE_MS = 250;
const PAUSE_MS = 1000;

export interface FrameCheck {
  /** One frame, `dt` ms after the one before, with the effect on or off during it. True once it should be dropped. */
  frame(dt: number, on: boolean): boolean;
}

/** `keptUp` is told each time a whole window goes by with the effect on and the machine keeping up. */
export function frameCheck(keptUp?: () => void): FrameCheck {
  const pace: number[] = [];
  let timed = 0;
  let long = 0;
  let late = 0;
  let failed = false;
  return {
    frame(dt, on) {
      if (failed || dt <= 0 || dt > PAUSE_MS) return failed;
      if (!on) {
        if (dt <= IDLE_MS) pace.push(dt);
        if (pace.length > PACE_KEPT) pace.shift();
        return false;
      }
      // The middle one, not the shortest: a frame that starts late makes the next one short, and one such frame would
      // make every ordinary frame after it look long.
      const usual = [...pace].sort((a, b) => a - b)[Math.floor(pace.length / 2)] ?? 0;
      const most = Math.max(LONG_MS, Math.min(SLOW_MS, usual * LONG_TIMES));
      if (dt > most) {
        long++;
        late += Math.min(LATE_MOST, dt - most);
      }
      failed = long >= TOO_MANY || (long >= FEW && late >= LATE_MS);
      if (++timed === WINDOW) {
        timed = long = late = 0;
        if (!failed) keptUp?.();
      }
      return failed;
    },
  };
}
