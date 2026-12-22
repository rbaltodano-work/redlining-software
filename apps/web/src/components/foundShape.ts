// The shape of the gold on the passage a reader came for (Pages.tsx markFound): one outline round its lines, each only
// as wide as its words, with every corner rounded, so a short last line has no gold after it.

export interface Line { left: number; right: number; top: number; bottom: number }

/** How far the gold reaches past the words, sideways and up and down, and how round its corners are (px). */
export const PAD_X = 4;
export const PAD_Y = 2;
const ROUND = 6;
/** The box the shape is cut from is this much larger than the paragraph all round (app.css `.doc-p.found::after`), so the path starts there. */
export const ROOM = 8;
/** Lines whose ends are nearer than this share the longer one's, so the edge isn't a run of tiny steps (px). */
const STEP = ROUND * 2;

/** Gives neighbours whose ends nearly meet the same end: the one further out (`out` is Math.max or Math.min). */
function even(ends: number[], out: (a: number, b: number) => number) {
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 1; i < ends.length; i++) {
      const [a, b] = [ends[i - 1]!, ends[i]!];
      if (a === b || Math.abs(a - b) >= STEP) continue;
      ends[i - 1] = ends[i] = out(a, b);
      changed = true;
    }
  }
  return ends;
}

/** An SVG path round `lines` (top to bottom, from the paragraph's corner), kept between `from` and `to`, where a page cuts the passage. */
export function foundShape(lines: Line[], from = -Infinity, to = Infinity): string {
  if (lines.length === 0) return '';
  const rights = even(lines.map((l) => l.right + PAD_X), Math.max);
  const lefts = even(lines.map((l) => l.left - PAD_X), Math.min);
  // Each line meets the next midway between them, so there are no gaps.
  const edges = [
    Math.max(from, lines[0]!.top - PAD_Y),
    ...lines.slice(1).map((l, i) => (lines[i]!.bottom + l.top) / 2),
    Math.min(to, lines.at(-1)!.bottom + PAD_Y),
  ];
  // Down the right-hand ends, and back up the left.
  const corners: [number, number][] = [];
  const add = (x: number, y: number) => corners.push([x, y]);
  lines.forEach((_, i) => {
    if (rights[i] !== rights[i - 1]) add(rights[i]!, edges[i]!);
    if (rights[i] !== rights[i + 1]) add(rights[i]!, edges[i + 1]!);
  });
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lefts[i] !== lefts[i + 1]) add(lefts[i]!, edges[i + 1]!);
    if (lefts[i] !== lefts[i - 1]) add(lefts[i]!, edges[i]!);
  }
  const at = (x: number, y: number) => `${+(x + ROOM).toFixed(2)} ${+(y + ROOM).toFixed(2)}`;
  return `${corners
    .map(([x, y], i) => {
      const toward = ([nx, ny]: [number, number]) => {
        const length = Math.hypot(nx - x, ny - y);
        const r = length && Math.min(ROUND, length / 2) / length;
        return at(x + (nx - x) * r, y + (ny - y) * r);
      };
      return `${i ? 'L' : 'M'}${toward(corners.at(i - 1)!)} Q${at(x, y)} ${toward(corners[(i + 1) % corners.length]!)}`;
    })
    .join(' ')} Z`;
}
