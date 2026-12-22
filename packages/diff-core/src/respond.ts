// The response to a round: the later draft, with the changes pushed back taken back out. A change accepted stays as
// the later draft has it; one pushed back goes back to the earlier draft's wording (a paragraph put in comes out, one
// taken out comes back where it was, one edited has its earlier words). A paragraph moved is one change in two places:
// pushing back either end puts it back where it was.

import { carryComments } from './comments.ts';
import type { Block, DocumentText, Paragraph } from './index.ts';

/**
 * The paragraphs of a response draft: `revised` with the changes at `pushedBack` (indexes into `blocks`) undone, from
 * `original`.
 */
export function respondTo(blocks: Block[], original: DocumentText, revised: DocumentText, pushedBack: Iterable<number>): Paragraph[] {
  const back = new Set(pushedBack);
  // A move pushed back at either end is pushed back at both.
  blocks.forEach((b, i) => {
    const other = b.kind === 'insert' ? b.movedFrom : b.kind === 'delete' ? b.movedTo : undefined;
    if (other === undefined) return;
    if (back.has(i)) back.add(other);
    else if (back.has(other)) back.add(i);
  });
  const out: Paragraph[] = [];
  blocks.forEach((b, i) => {
    const undo = back.has(i);
    switch (b.kind) {
      case 'equal':
        out.push(revised.paragraphs[b.revisedIndex]!);
        break;
      case 'insert':
        if (!undo) out.push(revised.paragraphs[b.revisedIndex]!);
        break;
      case 'delete':
        if (undo) out.push(original.paragraphs[b.originalIndex]!);
        break;
      case 'modify':
        out.push(undo ? original.paragraphs[b.originalIndex]! : revised.paragraphs[b.revisedIndex]!);
        break;
    }
  });
  // The later draft's comments come along, on the words as they now stand.
  return carryComments(revised.paragraphs, out).paragraphs;
}
