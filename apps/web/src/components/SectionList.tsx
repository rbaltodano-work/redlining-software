// Compare's list of changes, one line per section of the document: its name, and how much changed as two short bars,
// words put in and words taken out, longest for the section that changed most. Pointed at, the bars give way to the
// numbers and Triage's card for the change comes up beside the list (ChangePeek.tsx). A click goes to the section on the page; the one open
// unfolds its changes as the Record's clause history shows them (a thread, a coloured circle and the wording marked up),
// each a click away, and clicking its name again goes on to its next change.
import type { Block, ChangeSection, SectionChange } from '@redline/diff-core';
import { Flag } from 'lucide-react';
import type { CSSProperties } from 'react';
import { memo } from 'react';
import { NOISE_LABEL } from './Changes.tsx';
import { formatCount, plural } from './ui.tsx';
import { usePeek } from './workspace/ChangePeek.tsx';

/** Room for the longest section's bars, and the least a bar shows as: a dot. In pixels. */
const BARS = 56;
const DOT = 4;

export const sectionName = (s: ChangeSection) => s.clause ?? `Paragraph ${formatCount(s.changes[0]!.paragraph)}`;
export const sectionWords = (changes: SectionChange[]) => ({
  added: changes.reduce((n, c) => n + c.wordsAdded, 0),
  removed: changes.reduce((n, c) => n + c.wordsRemoved, 0),
});

/** A section that only moved says so: it has no words added or removed for the bars to show. */
function movedTag(changes: SectionChange[]): string | null {
  if (!changes.every((c) => c.moved)) return null;
  return changes.every((c) => c.kind === 'insert') ? 'Moved here' : changes.every((c) => c.kind === 'delete') ? 'Moved away' : 'Moved';
}

/** What a change did, as the Record's clause history names it, and what more there is to say of it. */
function changeHead(c: SectionChange): { kind: 'edited' | 'added' | 'removed' | 'moved'; label: string; more: string } {
  if (c.moved) {
    const at = formatCount(c.moved.paragraph);
    return c.kind === 'insert'
      ? { kind: 'moved', label: 'Moved here', more: `From paragraph ${at} of the earlier draft` }
      : { kind: 'moved', label: 'Moved away', more: `To paragraph ${at} of the later draft` };
  }
  const more = c.noise ? NOISE_LABEL[c.noise] : `Paragraph ${formatCount(c.paragraph)}`;
  if (c.kind === 'modify') return { kind: 'edited', label: 'Edited', more };
  return c.kind === 'insert' ? { kind: 'added', label: 'Put in', more } : { kind: 'removed', label: 'Taken out', more };
}

/** A changed paragraph's whole wording, marked up. Moved text is only moved, so it has no marks. */
const Wording = memo(function Wording({ block, moved }: { block: Block; moved: boolean }) {
  if (block.kind === 'modify') {
    return block.segments.map((s, i) => (s.kind === 'equal' ? <span key={i}>{s.text}</span> : s.kind === 'insert' ? <ins key={i}>{s.text}</ins> : <del key={i}>{s.text}</del>));
  }
  if (moved || block.kind === 'equal') return block.text;
  return block.kind === 'insert' ? <ins>{block.text}</ins> : <del>{block.text}</del>;
});

export function SectionRow({
  section,
  blocks,
  most,
  current,
  seen,
  flags,
  onOpen,
}: {
  section: ChangeSection;
  /** The redline's, for the changed paragraphs' wording. */
  blocks: Block[];
  /** Words changed in the section that changed most: the length of a full bar. */
  most: number;
  /** The change open on the page. */
  current: number | null;
  seen: Set<number>;
  /** Pushed back in Triage, by block, with the note if one was written. */
  flags: Map<number, { note?: string }>;
  onOpen: (block: number) => void;
}) {
  const peek = usePeek();
  const { changes } = section;
  const name = sectionName(section);
  const at = changes.findIndex((c) => c.block === current);
  const open = at >= 0;
  const unread = changes.filter((c) => !seen.has(c.block)).length;
  const { added, removed } = sectionWords(changes);
  const tag = movedTag(changes);
  const flagged = changes.filter((c) => flags.has(c.block));
  const bar = (n: number) => ({ width: Math.max(DOT, Math.round((n / Math.max(1, most)) * BARS)) });
  // Opened, its first change not yet read; clicked again, the one after.
  const next = open ? changes[(at + 1) % changes.length] : (changes.find((c) => !seen.has(c.block)) ?? changes[0]);
  const spoken = [
    `${name}: ${added || removed ? `${plural(added, 'word')} added, ${formatCount(removed)} removed` : (tag ?? 'no words changed')}`,
    changes.length > 1 && plural(changes.length, 'change'),
    flagged.length > 0 && 'pushed back in Triage',
    unread === 0 ? 'reviewed' : 'not reviewed yet',
  ];

  return (
    <div className={['sec', open && 'current', unread === 0 && 'read'].filter(Boolean).join(' ')}>
      <button
        className="sec-row"
        aria-current={open || undefined}
        aria-label={spoken.filter(Boolean).join('; ')}
        onClick={() => next && onOpen(next.block)}
        {...peek(name, changes)}
      >
        <span className="sec-name">{name}</span>
        {tag && <span className="mini-tag moved">{tag}</span>}
        {flagged.length > 0 && <Flag className="sec-flag" size={12} strokeWidth={2} aria-hidden="true" />}
        <span className="sec-diff" aria-hidden="true">
          <span className="sec-bars">
            {added > 0 && <i className="added" style={bar(added)} />}
            {removed > 0 && <i className="removed" style={bar(removed)} />}
            {added + removed === 0 && <i style={{ width: DOT }} />}
          </span>
          <span className="sec-counts">
            {added > 0 && <span className="added">+{formatCount(added)}</span>}
            {removed > 0 && <span className="removed">−{formatCount(removed)}</span>}
            {added + removed === 0 && <span>0</span>}
          </span>
        </span>
      </button>
      <div className={open ? 'fold' : 'fold out'} aria-hidden={!open || undefined} inert={!open}>
        <div className="fold-inner">
          <ol className="clause-history sec-changes" style={{ '--n': changes.length } as CSSProperties}>
            {changes.map((c, i) => {
              const { kind, label, more } = changeHead(c);
              return (
                <li key={c.block} className={`clause-version opens ${kind}`} style={{ '--i': i } as CSSProperties}>
                  <button className="sec-change" aria-current={c.block === current ? 'step' : undefined} onClick={() => onOpen(c.block)} {...peek(name, [c])}>
                    <span className="clause-version-head">
                      <span className="clause-version-dot" aria-hidden="true" />
                      <span className="history-read">{label}</span>
                      <span className="history-meta">{more}</span>
                    </span>
                    <span className="clause-version-text">
                      <Wording block={blocks[c.block]!} moved={!!c.moved} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
