// What the Record's two outlines share: Our points (PointsOutline.tsx) and the clauses (ClauseOutline.tsx).
import { clauseOf, editsBetween, inOneRun, type Block, type NetEdit } from '@redline/diff-core';
import type { ReactNode } from 'react';
import { plural } from '../ui.tsx';

const NUMBER = /^\s*(\d+[A-Za-z]?(?:\.\d+)*)\.?\s+/;
const EXCERPT = 180;
/** Places shown in a clause that changed in many. */
const FIRST_EDITS = 3;

/** A clause's own number, which hangs in the margin, and its name; a dash for one that has none. */
export function headOf(label: string): { number: string; title: string } {
  const number = NUMBER.exec(label)?.[1];
  return { number: number ? `${number}.` : '–', title: label.replace(NUMBER, '') };
}

export function OurPoint({ position }: { position: string }) {
  const said = position.trim();
  return (
    <>
      Our point
      <span className={said ? 'po-position' : 'po-position none'}>{said || 'Not written yet'}</span>
    </>
  );
}

/** What a change did, in one run: words out, then the words in for them, with a few either side. If `bare`, without them,
 * unless it changed more than one thing: several on end don't read. */
export function Words({ block, bare }: { block: Block; bare?: boolean }) {
  if (block.kind === 'equal') return null;
  if (block.kind !== 'modify') {
    const Mark = block.kind === 'insert' ? 'ins' : 'del';
    const body = block.text.trim().slice(clauseOf(block.text)?.length ?? 0).replace(/^[\s.:]+/, '') || block.text;
    return (
      <span className="po-words">
        <Mark>{body.length > EXCERPT ? `${body.slice(0, body.lastIndexOf(' ', EXCERPT))}…` : body}</Mark>
      </span>
    );
  }
  const side = (without: 'insert' | 'delete') =>
    block.segments
      .filter((s) => s.kind !== without)
      .map((s) => s.text)
      .join('')
      .replace(NUMBER, '');
  // Its heading is over it already, unless the heading is what changed.
  const [was, is] = [side('insert'), side('delete')];
  const heading = /^[^.:]{1,80}[.:]\s+/.exec(is)?.[0] ?? '';
  const from = clauseOf(block.segments.filter((s) => s.kind !== 'delete').map((s) => s.text).join('')) && was.startsWith(heading) ? heading.length : 0;
  const edits = editsBetween(was.slice(from), is.slice(from));
  const one = edits.length === 1 && [edits[0]!.first, edits[0]!.now].every((parts) => parts.filter((p) => p.changed).length <= 1);
  return <Edits edits={edits} bare={bare && one} />;
}

/** The places a clause changed, the first few of them. */
export function Edits({ edits, bare = false }: { edits: NetEdit[]; bare?: boolean }) {
  const more = edits.length - FIRST_EDITS;
  return (
    <>
      {edits.slice(0, FIRST_EDITS).map((e, i) => (
        <span key={i} className="po-words">
          {run(e, bare)}
        </span>
      ))}
      {more > 0 && <span className="po-more">and {plural(more, 'more change')}</span>}
    </>
  );
}

/** An edit in one run; the spaces at a mark's ends stay outside it. */
function run(edit: NetEdit, bare: boolean): ReactNode[] {
  return inOneRun(edit)
    .filter((s) => !bare || s.kind !== 'equal')
    .flatMap((s, i) => {
      const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s.text)!;
      const Mark = s.kind === 'insert' ? 'ins' : 'del';
      return [before, s.kind === 'equal' ? words : <Mark key={i}>{words}</Mark>, after || (bare && ' ')];
    });
}
