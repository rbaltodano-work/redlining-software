import { compareDocuments, type DocumentText } from '@redline/diff-core';
import { A4 } from '@redline/docx';
import { describe, expect, it } from 'vitest';
import { exportFile } from '../src/exportRedline.ts';
import type { Draft, Run } from '../src/model.ts';

// Invented text.
const draft = (name: string, iso: string, text: string): Draft => ({
  name,
  doc: { paragraphs: [{ text }] } satisfies DocumentText,
  layout: { font: { family: 'Calibri', sizePt: 11 }, page: A4, spacing: {} },
  date: { iso, source: 'file' },
});
const original = draft('Lease – draft 1', '2026-03-01', 'Rent is $1,000 a month.');
const revised = draft('Lease – draft 2', '2026-03-15', 'Rent is $1,200 a month.');
const run = { original, revised, redline: compareDocuments(original.doc, revised.doc) } as Run;

describe('exportFile', () => {
  it('makes a PDF named for the revised draft', async () => {
    const file = await exportFile(run, 'pdf');
    expect(file.name).toBe('Lease – draft 2 (redline).pdf');
    expect(await file.slice(0, 5).text()).toBe('%PDF-');
  });
});
