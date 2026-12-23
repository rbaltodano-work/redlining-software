// Compare's list of changes, one line per section of the document: its name, and how much changed as two short bars,
// words put in and words taken out, longest for the section that changed most. Pointed at, the bars give way to the
// numbers. A click goes to the section on the page; the one open
// unfolds its changes as the Record's clause history shows them (a thread, a coloured circle and the wording marked up),
// each a click away, and clicking its name again goes on to its next change. The line (DiffRow) and
// the changes under it (ChangeEntries) are also what Triage's columns list the cards sorted into them with, the latest unfolded.
import type { Block, ChangeSection, SectionChange } from '@redline/diff-core';
import { Flag } from 'lucide-react';
import type { ComponentProps, CSSProperties } from 'react';
import { memo } from 'react';
import { NOISE_LABEL } from './Changes.tsx';
import { formatCount, plural } from './ui.tsx';

/** Room for the longest section's bars, and the least a bar shows as: a dot. In pixels. */
const BARS = 56;
const DOT = 4;

export const sectionName = (s: ChangeSection) => s.clause ?? `Paragraph ${formatCount(s.changes[0]!.paragraph)}`;
export const sectionWords = (changes: SectionChange[]) => ({
  added: changes.reduce((n, c) => n + c.wordsAdded, 0),
  removed: changes.reduce((n, c) => n + c.wordsRemoved, 0),
});

/** Words changed in the section that changed most: the length of a full bar, in Compare and in Triage alike. */
export const mostWords = (sections: ChangeSection[]) => Math.max(0, ...sections.map((s) => sectionWords(s.changes)).map((n) => n.added + n.removed));

/** A section that only moved says so: it has no words added or removed for the bars to show. */
export function movedTag(changes: SectionChange[]): string | null {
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

/** One line of a list of changes: a name, and at the right how much changed, as bars that give way to the numbers while
 * the `.sec` around it is pointed at. */
export function DiffRow({
  name,
  added,
  removed,
  most,
  tag = null,
  flagged = false,
  notes,
  ...button
}: {
  name: string;
  added: number;
  removed: number;
  /** The length of a full bar, in words (mostWords). */
  most: number;
  /** Says it only moved. */
  tag?: string | null;
  /** Pushed back in Triage. */
  flagged?: boolean;
  /** What else a screen reader says of it, after the words changed. */
  notes: (string | false)[];
} & Omit<ComponentProps<'button'>, 'name' | 'aria-label' | 'children' | 'className'>) {
  const bar = (n: number) => ({ width: Math.max(DOT, Math.round((n / Math.max(1, most)) * BARS)) });
  const words = added || removed ? `${plural(added, 'word')} added, ${formatCount(removed)} removed` : (tag ?? 'no words changed');
  return (
    <button className="sec-row" aria-label={[`${name}: ${words}`, ...notes].filter(Boolean).join('; ')} {...button}>
      <span className="sec-name">{name}</span>
      {tag && <span className="mini-tag moved">{tag}</span>}
      {flagged && <Flag className="sec-flag" size={12} strokeWidth={2} aria-hidden="true" />}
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
  );
}

/** Changes written out under their line, on a thread: what each did and its wording marked up, each a click away. */
export function ChangeEntries({
  changes,
  blocks,
  current = null,
  places = false,
  onOpen,
}: {
  changes: SectionChange[];
  /** The redline's, for the changed paragraphs' wording. */
  blocks: Block[];
  /** The change open on the page. */
  current?: number | null;
  /** They are from all over the draft, not one section: each is named by where it is. */
  places?: boolean;
  onOpen: (block: number) => void;
}) {
  return (
    <ol className="clause-history sec-changes" style={{ '--n': changes.length } as CSSProperties}>
      {changes.map((c, i) => {
        const { kind, label, more } = changeHead(c);
        return (
          <li key={c.block} className={`clause-version opens ${kind}`} style={{ '--i': i } as CSSProperties}>
            <button className="sec-change" aria-current={c.block === current ? 'step' : undefined} onClick={() => onOpen(c.block)}>
              <span className="clause-version-head">
                <span className="clause-version-dot" aria-hidden="true" />
                <span className="history-read">{places ? (c.clause ?? `Paragraph ${formatCount(c.paragraph)}`) : label}</span>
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
  );
}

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
  /** The length of a full bar, in words (mostWords). */
  most: number;
  /** The change open on the page. */
  current: number | null;
  seen: Set<number>;
  /** Pushed back in Triage, by block, with the note if one was written. */
  flags: Map<number, { note?: string }>;
  onOpen: (block: number) => void;
}) {
  const { changes } = section;
  const name = sectionName(section);
  const at = changes.findIndex((c) => c.block === current);
  const open = at >= 0;
  const unread = changes.filter((c) => !seen.has(c.block)).length;
  const { added, removed } = sectionWords(changes);
  const flagged = changes.some((c) => flags.has(c.block));
  // Opened, its first change not yet read; clicked again, the one after.
  const next = open ? changes[(at + 1) % changes.length] : (changes.find((c) => !seen.has(c.block)) ?? changes[0]);

  return (
    <div className={['sec', open && 'current', unread === 0 && 'read'].filter(Boolean).join(' ')}>
      <DiffRow
        name={name}
        added={added}
        removed={removed}
        most={most}
        tag={movedTag(changes)}
        flagged={flagged}
        notes={[changes.length > 1 && plural(changes.length, 'change'), flagged && 'pushed back in Triage', unread === 0 ? 'reviewed' : 'not reviewed yet']}
        aria-current={open || undefined}
        onClick={() => next && onOpen(next.block)}
      />
      <div className={open ? 'fold' : 'fold out'} aria-hidden={!open || undefined} inert={!open}>
        <div className="fold-inner">
          <ChangeEntries changes={changes} blocks={blocks} current={current} onOpen={onOpen} />
        </div>
      </div>
    </div>
  );
}
