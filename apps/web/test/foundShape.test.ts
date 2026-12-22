import { describe, expect, it } from 'vitest';
import { PAD_X, PAD_Y, ROOM, foundShape } from '../src/components/foundShape.ts';

const line = (n: number, left: number, right: number) => ({ left, right, top: n * 20, bottom: n * 20 + 18 });
/** The outline's corners, from the paragraph's own corner: the control point of each rounded one. */
const corners = (path: string) => [...path.matchAll(/Q([-\d.]+) ([-\d.]+)/g)].map((m) => [Number(m[1]) - ROOM, Number(m[2]) - ROOM] as const);

describe('the gold round a passage', () => {
  it('is a rounded box round one line', () => {
    expect(corners(foundShape([line(0, 0, 100)]))).toEqual([[100 + PAD_X, -PAD_Y], [100 + PAD_X, 18 + PAD_Y], [-PAD_X, 18 + PAD_Y], [-PAD_X, -PAD_Y]]);
  });

  it('steps in where the last line is short', () => {
    expect(corners(foundShape([line(0, 0, 300), line(1, 0, 120)]))).toEqual([
      [304, -2], [304, 19], [124, 19], [124, 40], [-4, 40], [-4, -2],
    ]);
  });

  it('steps in on both sides of a centred line', () => {
    expect(corners(foundShape([line(0, 0, 300), line(1, 100, 200)]))).toHaveLength(8);
  });

  it('gives lines that end nearly together one edge', () => {
    expect(corners(foundShape([line(0, 0, 300), line(1, 0, 295), line(2, 0, 303)]))).toHaveLength(4);
  });

  it('stops where the page cuts the passage', () => {
    const ys = corners(foundShape([line(1, 0, 300), line(2, 0, 300)], 19, 59)).map(([, y]) => y);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([19, 59]);
  });

  it('is nothing without words', () => expect(foundShape([])).toBe(''));
});
