import { describe, expect, it } from 'vitest';
import { onFirstPage } from '../src/components/DraftPage.tsx';

type Shown = Parameters<typeof onFirstPage>[0];

/** A draft of `n` paragraphs of `length` letters, on A4 with 72pt margins, in 12pt. */
const draft = (n: number, length: number) =>
  ({
    doc: { paragraphs: Array.from({ length: n }, () => ({ text: 'x'.repeat(length) })) },
    layout: {
      page: { widthPt: 595.3, heightPt: 841.9, marginPt: { top: 72, right: 72, bottom: 72, left: 72 } },
      font: { sizePt: 12 },
      spacing: { lineMultiple: 1.15, afterPt: 8 },
    },
  }) as unknown as Shown;

describe('the paragraphs a thumbnail draws', () => {
  it('are all of them in a short draft', () => {
    expect(onFirstPage(draft(3, 400))).toHaveLength(3);
  });

  it('stop past the foot of the page, but never short of it', () => {
    const shown = onFirstPage(draft(200, 900)).length;
    // 900 letters at half their size wide (more than any ordinary font) are 12 lines: 4 such paragraphs fill the page.
    expect(shown).toBeGreaterThan(4);
    expect(shown).toBeLessThan(10);
  });

  it('are 40 at most, however short', () => {
    expect(onFirstPage(draft(200, 0)).length).toBeLessThanOrEqual(40);
  });
});
