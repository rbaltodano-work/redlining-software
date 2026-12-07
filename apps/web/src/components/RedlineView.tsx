// Renders the diff engine's change model as a redline: insertions underlined, deletions struck through.
import type { Block } from '@redline/diff-core';

export function blockId(index: number): string {
  return `block-${index}`;
}

export function BlockText({ block }: { block: Block }) {
  switch (block.kind) {
    case 'equal':
      return <>{block.text}</>;
    case 'insert':
      return <ins>{block.text}</ins>;
    case 'delete':
      return <del>{block.text}</del>;
    case 'modify':
      return (
        <>
          {block.segments.map((s, i) =>
            s.kind === 'insert' ? <ins key={i}>{s.text}</ins> : s.kind === 'delete' ? <del key={i}>{s.text}</del> : s.text,
          )}
        </>
      );
  }
}

export function RedlineView({ blocks }: { blocks: Block[] }) {
  return (
    <article className="redline">
      {blocks.map((block, i) => (
        <p key={i} id={blockId(i)} className={block.kind === 'equal' ? undefined : 'changed'}>
          <BlockText block={block} />
        </p>
      ))}
    </article>
  );
}
