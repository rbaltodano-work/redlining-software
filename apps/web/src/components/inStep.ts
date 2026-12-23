// Two drafts scrolled in step: the same text at the same height in both. Side by side does it with its two desks
// (Viewers.tsx), and Compare's thumbnail of the other draft with the page beside it (workspace/AgainstPicker.tsx).
import type { Block } from '@redline/diff-core';

/** Where the reader's eye is in a desk: a third of the way down. */
export const FOCUS_LINE = 0.3;

/** The same place in the two drafts, each in its own view's px, from the top down. */
export type Pair = [number, number];

/** The matching paragraphs (present in both drafts) where each view has them, in order, between the views' ends.
 * `tops`: each view's blockTops; `ends`: how tall each is. */
export function pairUp(blocks: Block[], tops: [Map<number, number>, Map<number, number>], ends: Pair): Pair[] {
  const pairs: Pair[] = [[0, 0]];
  blocks.forEach((block, i) => {
    if (block.kind !== 'equal' && block.kind !== 'modify') return;
    const a = tops[0].get(i);
    const b = tops[1].get(i);
    const last = pairs.at(-1)!;
    if (a !== undefined && b !== undefined && a > last[0] && b > last[1]) pairs.push([a, b]);
  });
  pairs.push(ends);
  return pairs;
}

/** Where `y` in one view is in the other. Between matches it is interpolated, so a paragraph only one draft has simply
 * takes up its own room. */
export function across(pairs: Pair[], from: 0 | 1, y: number): number {
  const to = from === 0 ? 1 : 0;
  let k = 0;
  while (k < pairs.length - 2 && pairs[k + 1]![from] <= y) k++;
  const p = pairs[k];
  if (!p) return 0;
  const q = pairs[k + 1] ?? p;
  const t = q[from] > p[from] ? Math.min(1, Math.max(0, (y - p[from]) / (q[from] - p[from]))) : 0;
  return p[to] + t * (q[to] - p[to]);
}
