import { describe, expect, it } from 'vitest';
import { beside, clearAt } from '../src/components/workspace/reach.ts';

const screen = { left: 0, top: 50, right: 1400, bottom: 900 };
const box = (left: number, top: number, w: number, h: number) => ({ left, top, right: left + w, bottom: top + h });

describe('where a page from the pile stands', () => {
  it('is at the left of the list, level with what is pointed at', () => {
    expect(beside(box(440, 400, 900, 80), 440, 176, 249, screen)).toEqual({ x: 440 - 28 - 176, y: 440 - 124.5 });
    // However far along the list that is.
    expect(beside(box(1240, 400, 100, 80), 440, 176, 249, screen).x).toBe(236);
  });
  it('comes nearer the list on a narrow window before giving up its place beside it', () => {
    expect(beside(box(204, 400, 640, 80), 204, 176, 249, screen)).toEqual({ x: 12, y: 440 - 124.5 });
    expect(beside(box(190, 400, 640, 80), 190, 176, 249, screen)).toEqual({ x: 12, y: 486 });
  });
  it('never leaves the screen, nor does the name under it', () => {
    expect(beside(box(440, 60, 900, 28), 440, 176, 249, screen).y).toBe(62);
    expect(beside(box(440, 860, 900, 80), 440, 176, 249, screen).y).toBe(900 - 12 - 34 - 249);
  });
  it('with no room at the left, leaves the line to be read: under it, or over it near the foot', () => {
    expect(beside(box(24, 300, 700, 80), 24, 176, 249, screen)).toEqual({ x: 12, y: 386 });
    expect(beside(box(24, 790, 700, 80), 24, 176, 249, screen)).toEqual({ x: 12, y: 790 - 6 - 34 - 249 });
  });
});

describe('when a page from the pile is clear of it', () => {
  it('is part of the way there, sooner the further it goes', () => {
    const near = clearAt(300, 0, 176, 249);
    const far = clearAt(900, 0, 176, 249);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    expect(near).toBeLessThan(1);
  });
  it('is only at the end when it stops short of clear', () => {
    expect(clearAt(100, 40, 176, 249)).toBe(1);
    expect(clearAt(0, 0, 176, 249)).toBe(1);
  });
});
