// Sample drafts for trying the tool: an invented equipment lease (not a real agreement), long enough to run over
// several A4 pages so pagination and synced scrolling can be seen.
import type { DocumentText } from '@redline/diff-core';
import { A4 } from '@redline/docx';
import type { DocLayout } from './components/Pages.tsx';

const doc = (paragraphs: string[]): DocumentText => ({ paragraphs: paragraphs.map((text) => ({ text })) });

const shared = {
  title: 'EQUIPMENT LEASE AGREEMENT',
  recitalA:
    'A. Lessor is in the business of leasing industrial equipment and owns the equipment described in Schedule A (the “Equipment”).',
  recitalB:
    'B. Lessee wishes to lease the Equipment for use at its operations yard, and Lessor is willing to lease it on the terms of this Agreement.',
  agreed: 'NOW, THEREFORE, in consideration of the mutual promises in this Agreement, the parties agree as follows:',
  definitions:
    '1. Definitions. “Effective Date” means the date on which the Equipment is delivered to the Site. “Site” means Lessee’s operations yard at 400 Harbor Road. “Business Day” means a day other than a Saturday, Sunday or public holiday in the State of Florida.',
  late:
    '4. Late payment. Any payment more than ten (10) days late bears interest at 1.5% per month, or the highest rate permitted by law if lower, from its due date until paid in full.',
  deposit:
    '5. Security deposit. On signing, Lessee shall pay Lessor a security deposit of $9,000. Lessor may apply the deposit to any amount Lessee owes under this Agreement and shall return the balance within thirty (30) days after the Equipment is returned.',
  delivery:
    '6. Delivery and installation. Lessor shall deliver the Equipment to the Site and install it in working order. Lessee shall give Lessor’s personnel reasonable access to the Site for that purpose during normal working hours.',
  use:
    '7. Use. Lessee shall use the Equipment only in the ordinary conduct of its business, by competent operators, and in accordance with the manufacturer’s instructions and all applicable laws. Lessee shall not move the Equipment from the Site without Lessor’s prior written consent.',
  alterations:
    '9. Alterations. Lessee shall not alter the Equipment or attach any accessory that cannot be removed without damage, except with Lessor’s prior written consent. Any part fitted to the Equipment becomes part of it and the property of Lessor.',
  title9:
    '10. Title. The Equipment remains the property of Lessor at all times. Lessee shall keep the Equipment free of all liens and shall not sell, assign, sublet or otherwise part with possession of it.',
  liability:
    '12. Limitation of liability. Neither party is liable to the other for any indirect or consequential loss, including loss of profit or business interruption, arising out of this Agreement, whether in contract, tort or otherwise.',
  indemnity:
    '13. Indemnity. Lessee shall indemnify Lessor against all claims, losses and expenses arising from the use, possession or operation of the Equipment during the term, except to the extent caused by Lessor’s negligence.',
  default:
    '14. Default. Lessee is in default if it fails to pay any amount within fifteen (15) days of its due date, breaches any other term and does not remedy the breach within thirty (30) days of notice, or becomes insolvent. On default, Lessor may terminate this Agreement by notice and repossess the Equipment.',
  notices:
    '16. Notices. Notices under this Agreement must be in writing and delivered by hand, by courier or by email to the addresses given in Schedule B. A notice is effective on receipt, or on the next Business Day if received after 5:00 p.m.',
  assignment:
    '17. Assignment. Lessor may assign its rights under this Agreement to a financing party on notice to Lessee. Lessee may not assign this Agreement without Lessor’s prior written consent.',
  law: '18. Governing law. This Agreement is governed by the laws of the State of Florida, and the parties submit to the exclusive jurisdiction of its courts.',
  entire:
    '19. Entire agreement. This Agreement, with its Schedules, is the entire agreement between the parties about its subject matter and supersedes all earlier discussions and proposals.',
  counterparts:
    '20. Counterparts. This Agreement may be signed in counterparts, including by electronic signature, each of which is an original and all of which together form one agreement.',
  witness: 'IN WITNESS WHEREOF, the parties have signed this Agreement on the date first written above.',
};

export const sampleOriginal = doc([
  shared.title,
  'This Equipment Lease Agreement (the “Agreement”) is made on 1 March 2026 between Northwind Leasing LLC, a Delaware limited liability company (“Lessor”), and Example Utility Co., a Florida corporation (“Lessee”).',
  shared.recitalA,
  shared.recitalB,
  shared.agreed,
  shared.definitions,
  '2. Term. The lease begins on the Effective Date and continues for thirty-six (36) months, unless ended earlier under this Agreement.',
  '3. Rent. Lessee shall pay rent of $4,500 per month, in advance, due on the first day of each month. Rent for any part month is prorated by day.',
  shared.late,
  shared.deposit,
  shared.delivery,
  shared.use,
  '8. Maintenance. Lessor shall maintain the Equipment in good working order at its own cost, including scheduled servicing and the replacement of worn parts.',
  shared.alterations,
  shared.title9,
  '11. Insurance. Lessee shall insure the Equipment against loss and damage for its full replacement value and shall name Lessor as loss payee on the policy.',
  shared.liability,
  shared.indemnity,
  shared.default,
  '15. Return. At the end of the term, Lessee shall make the Equipment available for collection at the Site in the same condition as delivered, fair wear and tear excepted.',
  shared.notices,
  shared.assignment,
  shared.law,
  shared.entire,
  shared.counterparts,
  shared.witness,
]);

export const sampleRevised = doc([
  shared.title,
  'This Equipment Lease Agreement (the “Agreement”) is made on 15 March 2026 between Northwind Leasing LLC, a Delaware limited liability company (“Lessor”), and Example Utility Co., a Florida corporation (“Lessee”).',
  shared.recitalA,
  shared.recitalB,
  shared.agreed,
  shared.definitions,
  '2. Term. The lease begins on the Effective Date and continues for forty-eight (48) months, unless ended earlier under this Agreement.',
  '3. Rent. Lessee shall pay rent of $4,200 per month, in advance, due on the fifth Business Day of each month. Rent for any part month is prorated by day.',
  shared.late,
  shared.deposit,
  shared.delivery,
  shared.use,
  '8. Maintenance. Lessor shall maintain the Equipment in good working order at its own cost, including scheduled servicing and the replacement of worn parts, except for damage caused by Lessee’s misuse or negligence.',
  shared.alterations,
  shared.title9,
  '11. Insurance. Lessee shall insure the Equipment against loss and damage for its full replacement value with an insurer rated A− or better, and shall name Lessor as loss payee and additional insured on the policy.',
  shared.liability,
  shared.indemnity,
  shared.default,
  '15. Return of Equipment. At the end of the term, Lessee shall return the Equipment to Lessor’s facility at 12 Dock Street at Lessee’s expense, in the same condition as delivered, fair wear and tear excepted.',
  '15A. Early termination. After the first twenty-four (24) months, Lessee may end this Agreement on ninety (90) days’ notice by paying an early termination fee equal to three (3) months’ rent.',
  shared.notices,
  shared.assignment,
  shared.law,
  shared.entire,
  shared.witness,
]);

/** The samples are laid out like a typical legal draft: A4, Times New Roman 12pt, Word’s default spacing. */
export const sampleLayout: DocLayout = {
  font: { family: 'Times New Roman', sizePt: 12 },
  page: A4,
  spacing: { afterPt: 8, lineMultiple: 1.08 },
};
