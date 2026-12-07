// The diff engine's change model as marked-up text: insertions as <ins>, deletions as <del>.
import type { ReactNode } from 'react';
import type { Block } from '@redline/diff-core';

/** A change, highlighted. Spaces at its ends stay outside the highlight, so it reads as a tidy pill. */
function Mark({ kind, text }: { kind: 'insert' | 'delete'; text: string }) {
  const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  if (!core) return <>{text}</>;
  const mark: ReactNode = kind === 'insert' ? <ins>{core}</ins> : <del>{core}</del>;
  return <>{lead}{mark}{trail}</>;
}

/** Inline: both drafts in one text. */
export function BlockText({ block }: { block: Block }) {
  switch (block.kind) {
    case 'equal':
      return <>{block.text}</>;
    case 'insert':
      return <Mark kind="insert" text={block.text} />;
    case 'delete':
      return <Mark kind="delete" text={block.text} />;
    case 'modify':
      return (
        <>
          {block.segments.map((s, i) =>
            s.kind === 'insert' ? <Mark key={i} kind="insert" text={s.text} /> : s.kind === 'delete' ? <Mark key={i} kind="delete" text={s.text} /> : s.text,
          )}
        </>
      );
  }
}

/** One side of a block: the original (with its deletions marked) or the revised (with its insertions). */
export function SideText({ block, side }: { block: Block; side: 'original' | 'revised' }) {
  switch (block.kind) {
    case 'equal':
      return <>{block.text}</>;
    case 'insert':
      return side === 'revised' ? <Mark kind="insert" text={block.text} /> : null;
    case 'delete':
      return side === 'original' ? <Mark kind="delete" text={block.text} /> : null;
    case 'modify':
      return (
        <>
          {block.segments.map((s, i) => {
            if (s.kind === 'equal') return s.text;
            if (side === 'original') return s.kind === 'delete' ? <Mark key={i} kind="delete" text={s.text} /> : null;
            return s.kind === 'insert' ? <Mark key={i} kind="insert" text={s.text} /> : null;
          })}
        </>
      );
  }
}
