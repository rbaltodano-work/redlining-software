// Synthetic sample drafts for trying the tool. Invented text, not a real agreement; always labeled as such on screen.
import type { DocumentText } from '@redline/diff-core';

const doc = (...paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });

export const sampleOriginal = doc(
  'EQUIPMENT LEASE AGREEMENT',
  'This Equipment Lease Agreement (the “Agreement”) is made on 1 March 2026 between Northwind Leasing LLC (“Lessor”) and Example Utility Co. (“Lessee”).',
  '1. Term. The lease begins on the Effective Date and continues for thirty-six (36) months.',
  '2. Rent. Lessee shall pay rent of $4,500 per month, due on the first day of each month.',
  '3. Late payment. Any payment more than ten (10) days late bears interest at 1.5% per month.',
  '4. Maintenance. Lessor shall maintain the Equipment in good working order at its own cost.',
  '5. Insurance. Lessee shall insure the Equipment against loss for its full replacement value.',
  '6. Governing law. This Agreement is governed by the laws of the State of Florida.',
);

export const sampleRevised = doc(
  'EQUIPMENT LEASE AGREEMENT',
  'This Equipment Lease Agreement (the “Agreement”) is made on 15 March 2026 between Northwind Leasing LLC (“Lessor”) and Example Utility Co. (“Lessee”).',
  '1. Term. The lease begins on the Effective Date and continues for forty-eight (48) months.',
  '2. Rent. Lessee shall pay rent of $4,200 per month, due on the fifth business day of each month.',
  '3. Late payment. Any payment more than ten (10) days late bears interest at 1.5% per month.',
  '4. Maintenance. Lessor shall maintain the Equipment in good working order at its own cost, except for damage caused by Lessee’s misuse.',
  '5. Return of Equipment. At the end of the term, Lessee shall return the Equipment to Lessor’s facility at Lessee’s expense.',
  '6. Governing law. This Agreement is governed by the laws of the State of Florida.',
);
