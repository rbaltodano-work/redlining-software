import { describe, expect, it } from 'vitest';
import { between, CLEAR, LONGEST, smearOf, WIDEST, type Place } from '../src/components/workspace/smear.ts';

const page: Place = { x: 500, y: 400, w: 280, h: 400, turn: 0, scale: 1 };
const FRAME = 1000 / 60;
/** The page after a frame at this speed (px a second). */
const moved = (vx: number, vy: number, more: Partial<Place> = {}): Place => ({ ...page, x: page.x + (vx * FRAME) / 1000, y: page.y + (vy * FRAME) / 1000, ...more });

describe('how a page smears', () => {
  it('is clear standing still, or with no time gone by', () => {
    expect(smearOf(page, page, FRAME)).toEqual(CLEAR);
    expect(smearOf(page, moved(900, 0), 0)).toEqual(CLEAR);
    expect(smearOf(page, moved(4, 0), FRAME)).toEqual(CLEAR);
  });
  it('streaks along the way it goes, longer the faster, up to a limit', () => {
    const slow = smearOf(page, moved(500, 0), FRAME);
    const fast = smearOf(page, moved(4000, 0), FRAME);
    expect(slow.dy).toBe(0);
    expect(fast.dx).toBeGreaterThan(slow.dx);
    expect(smearOf(page, moved(0, 90_000), FRAME)).toEqual({ dx: 0, dy: LONGEST, sx: 0, sy: 0 });
    const slant = smearOf(page, moved(-1000, 1000), FRAME);
    expect(slant.dx).toBe(-slant.dy);
  });
  it('shows on a page just lifting under the pointer', () => {
    const lift = smearOf(page, moved(0, -40), FRAME);
    expect(Math.abs(lift.dy)).toBeGreaterThanOrEqual(0.5);
    expect(Math.abs(lift.dy)).toBeLessThan(2);
  });
  it('spreads as it grows or turns in place, more the way its edges move further', () => {
    const grown = smearOf(page, { ...page, w: 284, h: 284 / 0.7 }, FRAME);
    expect([grown.dx, grown.dy]).toEqual([0, 0]);
    expect(grown.sy).toBeGreaterThanOrEqual(grown.sx);
    expect(grown.sx).toBeGreaterThan(0);
    // Turning, it is the long side's ends that go furthest, sideways.
    const turned = smearOf(page, { ...page, turn: 0.05 }, FRAME);
    expect(turned.sx).toBeGreaterThan(turned.sy);
    expect(smearOf(page, { ...page, w: 900, h: 1286 }, FRAME)).toMatchObject({ sx: WIDEST, sy: WIDEST });
  });
  it("is in the page's own px and turn, as its filter is", () => {
    const full = smearOf(page, moved(2000, 0), FRAME);
    expect(smearOf({ ...page, scale: 0.5 }, moved(2000, 0, { scale: 0.5 }), FRAME).dx).toBeCloseTo(full.dx * 2, 0);
    const quarter = Math.PI / 2;
    const side = smearOf({ ...page, turn: quarter }, moved(2000, 0, { turn: quarter }), FRAME);
    expect(side.dx).toBe(0);
    expect(side.dy).toBe(-full.dx);
  });
});

describe('a flight worked out rather than read', () => {
  it('sets off from one place, comes to rest at the other, and is part way between them', () => {
    const to: Place = { x: 900, y: 200, w: 140, h: 200, turn: 0.1, scale: 0.5 };
    expect(between(page, to, 0)).toEqual(page);
    expect(between(page, to, 1)).toEqual(to);
    expect(between(page, to, 0.5)).toEqual({ x: 700, y: 300, w: 210, h: 300, turn: 0.05, scale: 0.75 });
  });
});
