import { describe, expect, it } from 'vitest';
import { compareDocuments, diffWords, similarity, tokenize, type DocumentText } from '../src/index.ts';

const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });

describe('compareDocuments', () => {
  it('reports no changes for identical drafts', () => {
    const d = doc('1. Definitions.', '2. Term.');
    const r = compareDocuments(d, d);
    expect(r.blocks.every((b) => b.kind === 'equal')).toBe(true);
    expect(r.stats).toEqual({
      paragraphsModified: 0,
      paragraphsInserted: 0,
      paragraphsDeleted: 0,
      wordsInserted: 0,
      wordsDeleted: 0,
    });
  });

  it('ignores whitespace-only differences between paragraphs', () => {
    const r = compareDocuments(doc('The  Tenant shall pay.'), doc('The Tenant shall pay. '));
    expect(r.blocks.map((b) => b.kind)).toEqual(['equal']);
  });

  it('finds whole inserted and deleted paragraphs', () => {
    const r = compareDocuments(
      doc('Recitals.', 'Old clause about pets.', 'Signatures.'),
      doc('Recitals.', 'Signatures.', 'Exhibit A.'),
    );
    expect(r.blocks.map((b) => b.kind)).toEqual(['equal', 'delete', 'equal', 'insert']);
    expect(r.stats.paragraphsDeleted).toBe(1);
    expect(r.stats.paragraphsInserted).toBe(1);
  });

  it('shows an edited paragraph as one modified block with word-level changes', () => {
    const r = compareDocuments(
      doc('Intro.', 'The Tenant shall pay rent of $1,000 on the first day of each month.'),
      doc('Intro.', 'The Tenant shall pay rent of $1,200 on the fifth day of each month.'),
    );
    expect(r.blocks.map((b) => b.kind)).toEqual(['equal', 'modify']);
    const modified = r.blocks[1];
    if (modified?.kind !== 'modify') throw new Error('expected modify');
    const deleted = modified.segments.filter((s) => s.kind === 'delete').map((s) => s.text.trim());
    const inserted = modified.segments.filter((s) => s.kind === 'insert').map((s) => s.text.trim());
    expect(deleted.join(' ')).toContain('1,000');
    expect(deleted.join(' ')).toContain('first');
    expect(inserted.join(' ')).toContain('1,200');
    expect(inserted.join(' ')).toContain('fifth');
    expect(r.stats.paragraphsModified).toBe(1);
  });

  it('keeps an inserted paragraph that sits before an edited one in order', () => {
    const r = compareDocuments(
      doc('A.', 'Landlord may enter the premises with notice.', 'Z.'),
      doc('A.', 'New clause on parking.', 'Landlord may enter the premises with 24 hours notice.', 'Z.'),
    );
    expect(r.blocks.map((b) => b.kind)).toEqual(['equal', 'insert', 'modify', 'equal']);
  });

  it('treats a short paragraph replaced in place as an edit', () => {
    const r = compareDocuments(doc('Fees.', 'Fees are $10,000.', 'End.'), doc('Fees.', 'Fees are $12,500, payable net 30.', 'End.'));
    expect(r.blocks.map((b) => b.kind)).toEqual(['equal', 'modify', 'equal']);
  });

  it('does not pair unrelated paragraphs', () => {
    const r = compareDocuments(doc('Governing law is Florida.'), doc('Exhibit B lists the equipment.'));
    expect(r.blocks.map((b) => b.kind)).toEqual(['delete', 'insert']);
  });

  // Regression: a paragraph with many small edits must not come out as one whole-paragraph replacement.
  it('tracks every small edit in a heavily negotiated clause that sits next to another edited clause', () => {
    const warranty =
      'Seller warrants that the Equipment will be free from defects in materials and workmanship for twelve months after delivery, and Seller will repair or replace any defective Equipment at no cost to Buyer within thirty days of notice.';
    const warrantyRevised =
      'Contractor represents that all Deliverables shall be free of faults in design, materials or workmanship for twenty-four months following acceptance, and Contractor shall promptly correct or replace each nonconforming Deliverable at its sole expense within fifteen business days of written notice.';
    const payment = 'Payment terms are net thirty days from receipt of a correct invoice.';
    const paymentRevised = 'Payment terms are net forty-five days from receipt of a correct invoice.';
    expect(similarity(warranty, warrantyRevised)).toBeLessThan(0.5); // below the normal pairing bar

    const r = compareDocuments(doc('A.', warranty, payment, 'Z.'), doc('A.', warrantyRevised, paymentRevised, 'Z.'));
    expect(r.blocks.map((b) => b.kind)).toEqual(['equal', 'modify', 'modify', 'equal']);
    const edited = r.blocks[1];
    if (edited?.kind !== 'modify') throw new Error('expected modify');
    const deleted = edited.segments.filter((s) => s.kind === 'delete').map((s) => s.text.trim());
    const inserted = edited.segments.filter((s) => s.kind === 'insert').map((s) => s.text.trim());
    expect(deleted).toEqual(expect.arrayContaining(['Seller', 'warrants', 'twelve', 'thirty']));
    expect(inserted).toEqual(expect.arrayContaining(['Contractor', 'represents', 'twenty-four', 'fifteen']));
    expect(deleted.length).toBeGreaterThanOrEqual(15); // separate marks, not one struck-out block
    expect(r.stats.paragraphsDeleted).toBe(0);
    expect(r.stats.paragraphsInserted).toBe(0);
  });

  it('pairs each edited paragraph with its own revision even when a neighbour looks closer', () => {
    const r = compareDocuments(
      doc('A.', 'Notices must be given in writing.', 'Notices must be given in writing and delivered by hand or courier.', 'Z.'),
      doc(
        'A.',
        'Notices must be given in writing and signed by an authorised officer.',
        'Notices must be given in writing and delivered by courier.',
        'Z.',
      ),
    );
    expect(r.blocks.map((b) => b.kind)).toEqual(['equal', 'modify', 'modify', 'equal']);
    const [first, second] = r.blocks.slice(1, 3);
    if (first?.kind !== 'modify' || second?.kind !== 'modify') throw new Error('expected modify');
    expect([first.originalIndex, first.revisedIndex, second.originalIndex, second.revisedIndex]).toEqual([1, 1, 2, 2]);
  });

  it('still shows a wholesale rewrite of several paragraphs as deletions and insertions', () => {
    const r = compareDocuments(
      doc(
        'A.',
        'This Agreement shall be governed by the laws of the State of Florida.',
        'The parties submit to the courts of Hillsborough County.',
        'Each party shall bear its own costs of the dispute.',
        'The prevailing party may recover reasonable attorneys fees.',
        'Z.',
      ),
      doc(
        'A.',
        'The Buyer shall provide the Seller with access to the Site during business hours.',
        'Installation shall be completed within ten days of delivery of the equipment.',
        'The Seller shall remove all packaging from the Site on completion.',
        'Training for up to five operators is included in the price.',
        'Z.',
      ),
    );
    expect(r.blocks.filter((b) => b.kind === 'modify')).toHaveLength(0);
  });
});

describe('diffWords', () => {
  it('rebuilds both texts from its segments', () => {
    const before = 'shall not be unreasonably withheld';
    const after = 'shall not be unreasonably withheld, conditioned or delayed';
    const segs = diffWords(before, after);
    expect(segs.filter((s) => s.kind !== 'insert').map((s) => s.text).join('')).toBe(before);
    expect(segs.filter((s) => s.kind !== 'delete').map((s) => s.text).join('')).toBe(after);
  });
});

describe('tokenize', () => {
  it('keeps amounts, section numbers and possessives whole', () => {
    expect(tokenize('Pay $1,000 under 3.2(a), the Tenant’s duty.')).toEqual([
      'Pay', ' ', '$', '1,000', ' ', 'under', ' ', '3.2', '(', 'a', ')', ',', ' ', 'the', ' ', 'Tenant’s', ' ', 'duty', '.',
    ]);
  });

  it('loses no characters', () => {
    const text = '  Section 4.1 — “Rent”;\n\tdue 2026-12-07.  ';
    expect(tokenize(text).join('')).toBe(text);
  });
});

describe('similarity', () => {
  it('is 1 for the same words and 0 for none in common', () => {
    expect(similarity('a b c', 'C B A')).toBe(1);
    expect(similarity('a b', 'c d')).toBe(0);
  });
});
