import { describe, expect, it } from 'vitest';
import { frameCheck } from '../src/components/workspace/frameCheck.ts';

const HZ60 = 16.7;
const HZ120 = 8.3;

/** Slides one after another, as the chooser's: 2 frames getting going, 19 blurred, 24 settling, then a pause. Gives
 * the slide (from 1) the blur was dropped in, or null if it never was. */
function droppedIn(dt: (slide: number, frame: number, on: boolean) => number, slides = 20): number | null {
  const check = frameCheck();
  for (let s = 1; s <= slides; s++) {
    check.frame(2000, false);
    for (let f = 0; f < 45; f++) {
      const on = f >= 2 && f < 21;
      if (check.frame(dt(s, f, on), on)) return s;
    }
  }
  return null;
}

describe('frameCheck: kept while the machine keeps up', () => {
  it('at a steady pace', () => {
    expect(droppedIn(() => HZ60)).toBeNull();
    expect(droppedIn(() => HZ120)).toBeNull();
  });

  it('after one short frame, which once made every later frame look long', () => {
    expect(droppedIn((s, f) => (s === 5 && f === 2 ? 8.3 : HZ60))).toBeNull();
  });

  it('when every slide starts with a late frame and a short one', () => {
    expect(droppedIn((_, f) => (f === 0 ? 25 : f === 1 ? 8.4 : HZ60))).toBeNull();
  });

  it('on a 120Hz display when the blurred frames run at 60', () => {
    expect(droppedIn((_, __, on) => (on ? HZ60 : HZ120))).toBeNull();
  });

  it('when a few blurred frames are missed', () => {
    expect(droppedIn((_, f) => (f === 5 || f === 12 ? 33.4 : HZ60))).toBeNull();
  });

  it('on a display that is slow with or without the blur', () => {
    expect(droppedIn(() => 33.3)).toBeNull();
  });

  it('when what the slide opens takes a while to draw, once', () => {
    expect(droppedIn((_, f) => (f === 3 ? 800 : HZ60))).toBeNull();
  });

  it('and says so, once for each window of frames it was on', () => {
    let kept = 0;
    const check = frameCheck(() => kept++);
    for (let i = 0; i < 48; i++) check.frame(HZ60, true);
    expect(kept).toBe(2);
    for (let i = 0; i < 48; i++) check.frame(HZ60, false);
    expect(kept).toBe(2);
  });
});

describe('frameCheck: dropped when the blur is too much', () => {
  it('once blurred frames keep running long', () => {
    expect(droppedIn((_, __, on) => (on ? 40 : HZ60))).toBe(1);
    expect(droppedIn((_, __, on) => (on ? 33.4 : HZ120))).toBe(1);
  });

  it('within a movement of only a few frames, as on a very slow machine', () => {
    const check = frameCheck(() => expect.unreachable());
    check.frame(HZ60, false);
    expect([250, 283, 283].map((dt) => check.frame(dt, true))).toEqual([false, false, true]);
  });

  it('on a machine too slow for its own pace to be an excuse', () => {
    expect(droppedIn(() => 60)).toBe(1);
  });

  it('and stays dropped for that check, while a new one starts afresh', () => {
    const check = frameCheck();
    for (let i = 0; i < 24; i++) check.frame(40, true);
    expect(check.frame(HZ60, false)).toBe(true);
    expect(frameCheck().frame(HZ60, true)).toBe(false);
  });
});
