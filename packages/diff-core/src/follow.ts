// What the next round did with a change: a change of one round (a draft against the one before it) followed into the
// round after (that draft against the next). For a point pushed back, it says whether the other side gave it up.

import type { Block, Redline } from './index.ts';
import { evenQuotes } from './text.ts';

export interface FollowUp {
  /** `undone`: the next draft has the paragraph as it was before the change (an edit put back as it was, a paragraph
   * put in taken out again, one taken out put back). `changed`: the next draft changed it again some other way.
   * `kept`: the next draft left it as the change made it. */
  outcome: 'undone' | 'changed' | 'kept';
  /** Its block in the next round, where the next draft changed it (none when kept). */
  block?: number;
}

const squash = (t: string) => evenQuotes(t).replace(/\s+/g, ' ').trim();
const before = (b: Block) => (b.kind === 'modify' ? b.segments.filter((s) => s.kind !== 'insert').map((s) => s.text).join('') : b.kind === 'insert' ? '' : b.text);
const after = (b: Block) => (b.kind === 'modify' ? b.segments.filter((s) => s.kind !== 'delete').map((s) => s.text).join('') : b.kind === 'delete' ? '' : b.text);

/**
 * Block `block` of `redline` (drafts k → k + 1) followed into `next` (drafts k + 1 → k + 2). Null for an unchanged
 * block or one not in `redline`.
 */
export function followUp(redline: Redline, block: number, next: Redline): FollowUp | null {
  const b = redline.blocks[block];
  if (!b || b.kind === 'equal') return null;

  // A paragraph taken out (not moved): put back in the next draft, or still out.
  if (b.kind === 'delete' && b.movedTo === undefined) {
    const was = squash(b.text);
    const back = next.blocks.findIndex((n) => n.kind === 'insert' && n.movedFrom === undefined && squash(n.text) === was);
    return back === -1 ? { outcome: 'kept' } : { outcome: 'undone', block: back };
  }

  // Otherwise the paragraph is in the later draft (a moved paragraph: where it went), and the next round says what
  // became of it.
  const at = b.kind === 'delete' ? redline.blocks[b.movedTo!] : b;
  if (!at || at.kind === 'delete' || at.kind === 'equal') return null;
  const p = at.revisedIndex;
  const j = next.blocks.findIndex((n) => n.kind !== 'insert' && n.originalIndex === p);
  const n = next.blocks[j];
  if (!n || n.kind === 'equal') return { outcome: 'kept' };
  if (n.kind === 'delete') {
    // Taken out: undoes a paragraph put in; for an edit or a move it is a further change.
    return { outcome: b.kind === 'insert' && b.movedFrom === undefined && n.movedTo === undefined ? 'undone' : 'changed', block: j };
  }
  // Edited again: back to the words it had before the change, or to something else.
  const undone = b.kind === 'modify' && squash(after(n)) === squash(before(b));
  return { outcome: undone ? 'undone' : 'changed', block: j };
}
