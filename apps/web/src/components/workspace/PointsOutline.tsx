// The Record's Our points, as an outline: every change flagged in Triage, with our position and what came of it.
//   I.      what became of the point: not taken up, changed since, no answer yet, resolved
//   2.      the clause, under its own number in the document
//   a. b.   what the draft changed, our point on it, what the next draft did: each draft's words marked as in Compare,
//           and its name opens the change there
import type { ProjectDraft, Run } from '../../model.ts';
import { formatCount, plural } from '../ui.tsx';
import { headOf, OurPoint, Words } from './outlineParts.tsx';
import type { Point } from './Record.tsx';
import type { Round } from './rounds.ts';

const GROUPS: { status: Point['status']; title: string }[] = [
  { status: 'kept', title: 'Not taken up' },
  { status: 'changed', title: 'Changed since' },
  { status: 'waiting', title: 'No answer yet' },
  { status: 'undone', title: 'Resolved' },
];
const ROMAN = ['I', 'II', 'III', 'IV'];

export function PointsOutline({
  points,
  runs,
  rounds,
  name,
  answer,
  clauseOf,
  onOpenPair,
}: {
  points: Point[];
  runs: Run[];
  rounds: Round[];
  name: (d: ProjectDraft | undefined) => string;
  answer: (p: Point) => string;
  /** The clause it is about, by its key in the other views: it glides between them (regroup.ts). */
  clauseOf: (p: Point) => string;
  onOpenPair: (a: ProjectDraft, b: ProjectDraft, block?: number) => void;
}) {
  const groups = GROUPS.map((g) => ({ ...g, points: points.filter((p) => p.status === g.status) })).filter((g) => g.points.length > 0);
  return (
    <ol className="po">
      {groups.map((g, i) => (
        <li key={g.status} className="po-group">
          <h4>
            <span className="po-num">{ROMAN[i]}.</span>
            {g.title} <span className="rc-count">{formatCount(g.points.length)}</span>
          </h4>
          <ol>
            {g.points.map((p) => {
              const { number, title } = headOf(p.quiet ? `${plural(p.quiet, 'edit')}, no words` : (p.summary.clause ?? `Paragraph ${formatCount(p.summary.paragraph)}`));
              const block = p.quiet ? undefined : runs.find((r) => r.originalId === p.a.id && r.revisedId === p.b.id)?.redline.blocks[p.block];
              const next = p.status === 'changed' && p.nextBlock !== undefined ? rounds.find((r) => r.a.id === p.b.id)?.redline.blocks[p.nextBlock] : undefined;
              return (
                <li key={p.key} className="po-item" data-clause={clauseOf(p)}>
                  <span className="po-num">{number}</span>
                  <h5>{title}</h5>
                  <ol>
                    <li>
                      <button className="text-btn" onClick={() => onOpenPair(p.a, p.b, p.block)}>
                        {name(p.b)} {didTo(p)}
                      </button>
                      {block && <Words block={block} />}
                    </li>
                    <li>
                      <OurPoint position={p.position} />
                    </li>
                    {p.next && (
                      <li>
                        {p.nextBlock === undefined ? (
                          answer(p)
                        ) : (
                          <button className="text-btn" onClick={() => onOpenPair(p.b, p.next!, p.nextBlock)}>
                            {answer(p)}
                          </button>
                        )}
                        {next && <Words block={next} />}
                      </li>
                    )}
                  </ol>
                </li>
              );
            })}
          </ol>
        </li>
      ))}
    </ol>
  );
}

function didTo(p: Point): string {
  if (p.summary.moved) return 'moved it';
  return p.summary.kind === 'insert' ? 'put it in' : p.summary.kind === 'delete' ? 'took it out' : 'changed it';
}
