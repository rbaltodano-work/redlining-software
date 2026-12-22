import { readDocx } from '@redline/docx';
import { describe, expect, it } from 'vitest';
import { exportClean } from '../src/exportRedline.ts';
import type { Draft } from '../src/model.ts';

describe('a clean copy of a draft', () => {
  it('holds the draft’s text under a safe name that says it is clean', async () => {
    const draft = {
      name: 'Pump hire: draft 2/3',
      doc: { paragraphs: [{ text: '1. Hire. The pump is hired for ten days.' }] },
      layout: { font: {}, page: { widthPt: 612, heightPt: 792, marginPt: { top: 72, right: 72, bottom: 72, left: 72 } }, spacing: {} },
      date: { iso: '2026-03-01', source: 'written' },
    } satisfies Draft;
    const file = exportClean(draft);
    expect(file.name).toBe('Pump hire draft 2 3 (clean).docx');
    expect(readDocx(new Uint8Array(await file.arrayBuffer())).paragraphs).toEqual(draft.doc.paragraphs);
  });
});
