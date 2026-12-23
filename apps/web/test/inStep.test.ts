import { compareDocuments } from '@redline/diff-core';
import { describe, expect, it } from 'vitest';
import { across, pairUp } from '../src/components/inStep.ts';

const doc = (...texts: string[]) => ({ paragraphs: texts.map((text) => ({ text })) });
// The second draft has a paragraph the first doesn't, between the two they share.
const { blocks } = compareDocuments(doc('1. The Tenant shall pay rent.', '2. The Tenant shall keep a dog.'), doc('1. The Tenant shall pay rent.', 'Nothing here limits a claim in court.', '2. The Tenant shall keep a dog.'));
const at = (...tops: [number, number][]) => new Map(tops);

describe('two drafts scrolled in step', () => {
  // A small view of the first draft, and the second at ten times its size.
  const pairs = pairUp(blocks, [at([0, 10], [2, 20]), at([0, 100], [1, 200], [2, 400])], [50, 700]);

  it('puts the paragraphs both have at the same place', () => {
    expect(pairs).toEqual([[0, 0], [10, 100], [20, 400], [50, 700]]);
    expect(across(pairs, 1, 100)).toBe(10);
    expect(across(pairs, 1, 400)).toBe(20);
    expect(across(pairs, 0, 20)).toBe(400);
  });

  it('goes evenly between them, past a paragraph only one has', () => {
    expect(across(pairs, 1, 250)).toBe(15);
    expect(across(pairs, 0, 15)).toBe(250);
  });

  it('stays within the drafts, and holds with nothing laid out', () => {
    expect(across(pairs, 1, -20)).toBe(0);
    expect(across(pairs, 1, 900)).toBe(50);
    expect(across([], 1, 100)).toBe(0);
  });
});
