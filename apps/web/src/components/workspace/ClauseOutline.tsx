// The Record's clauses as an outline, for All changes, To read and Figures: in the contract's own order.
//   2.      the clause, under its own number in the document; its name unfolds its wording in every draft
//           from the first draft to now, in one run, where more than one draft changed it
//   a. b.   how it got there: what each draft changed (which opens there in Compare), our points and what came of them.
//           With one change and nothing to say about it, that line alone, without a letter
import type { NetChange } from '@redline/diff-core';
import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import type { ProjectDraft } from '../../model.ts';
import { formatCount } from '../ui.tsx';
import { Edits, headOf, OurPoint, Words } from './outlineParts.tsx';
import type { Clause, Point, RecordPlace } from './Record.tsx';
import type { Round } from './rounds.ts';

/** Clauses shown before "Show all", which is only offered for more than a few others. */
const FIRST_CLAUSES = 20;
const A_FEW = 5;

export function ClauseOutline({
  place,
  view,
  rows,
  rounds,
  drafts,
  name,
  answer,
  onOpen,
  wording,
  foot,
}: {
  place: RecordPlace;
  view: string;
  rows: Clause[];
  rounds: Round[];
  drafts: ProjectDraft[];
  name: (d: ProjectDraft | undefined) => string;
  answer: (p: Point) => string;
  onOpen: (round: number, block: number) => void;
  wording: (paragraph: number) => ReactNode;
  foot: string;
}) {
  // Unfolded already as the outline comes up: its wording is just there, without rising in.
  const [there] = useState(place.table === view ? place.open : null);
  const [all, setAll] = useState(place.table === view && place.all);
  const [open, setOpen] = useState(there);
  // Clauses opened once keep their wording, so it is still there while they fold shut.
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(open === null ? [] : [open]));
  useEffect(() => void Object.assign(place, { table: view, all, open }), [place, view, all, open]);
  const toggle = (key: string) => {
    setOpen(open === key ? null : key);
    setOpened(new Set(opened).add(key));
  };
  const long = rows.length > FIRST_CLAUSES + A_FEW;
  const shown = all || !long ? rows : rows.slice(0, FIRST_CLAUSES);

  if (rows.length === 0) return <p className="rc-none">No draft has changed any words yet.</p>;
  return (
    <>
      <ol className="po po-clauses">
        {shown.map((c) => {
          const { number, title } = headOf(c.label);
          const { paragraph } = c;
          const isOpen = open === c.key;
          const steps = stepsOf(c, rounds, drafts, name, answer);
          const unread = c.changes.filter((x) => x.unread).length;
          return (
            <li key={c.key} className="po-item" data-clause={c.key}>
              <span className={unread > 0 ? 'po-num unread' : 'po-num'}>{number}</span>
              <h5>
                {paragraph === null ? (
                  title
                ) : (
                  <button className="po-open" aria-expanded={isOpen} title="Its wording in every draft" onClick={() => toggle(c.key)}>
                    {title}
                    <ChevronDown size={14} strokeWidth={1.6} aria-hidden="true" />
                  </button>
                )}
                {unread > 0 && <span className="sr-only"> (not yet read)</span>}
              </h5>
              {c.changes.length > 1 && (
                <p className="po-net">
                  <Net net={c.net} first={name(drafts[0])} />
                </p>
              )}
              <ol className={steps.length === 1 ? 'po-one' : undefined}>
                {steps.map((s) => (
                  // Which of them are unread, where some are and some aren't.
                  <li key={s.key} className={s.unread && unread < c.changes.length ? 'unread' : undefined}>
                    {s.open ? (
                      <button className="text-btn" onClick={() => onOpen(s.open!.round, s.open!.block)}>
                        {s.label}
                      </button>
                    ) : (
                      s.label
                    )}
                    {s.words}
                  </li>
                ))}
              </ol>
              {paragraph !== null && (
                <div className={isOpen ? 'fold' : 'fold out'} aria-hidden={!isOpen} inert={!isOpen}>
                  <div className="fold-inner">{opened.has(c.key) && <div className={c.key === there ? 'rc-wording there' : 'rc-wording'}>{wording(paragraph)}</div>}</div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {(long || foot) && (
        <p className="rc-foot">
          {long && (
            <button className="text-btn" onClick={() => setAll((a) => !a)}>
              {all ? 'Show fewer' : `Show all ${formatCount(rows.length)}`}
            </button>
          )}
          {foot && <span>{foot}</span>}
        </p>
      )}
    </>
  );
}

/** From the first draft to now. */
function Net({ net, first }: { net: NetChange; first: string }) {
  if (net.state === 'same') return <>Back as in {first}</>;
  if (net.state === 'moved') return <>Moved, its words the same</>;
  if (net.state === 'passing') return <>Put in, then taken out</>;
  return (
    <>
      {net.state === 'added' ? `Not in ${first}` : net.state === 'removed' ? 'Taken out' : `${first} to now`}
      <Edits edits={net.edits} />
    </>
  );
}

/** A lettered line. */
interface Step {
  key: string;
  /** Its place: the draft it happened in, a change before our point on it. */
  at: number;
  label: ReactNode;
  words?: ReactNode;
  open?: { round: number; block: number };
  unread?: boolean;
}

function stepsOf(c: Clause, rounds: Round[], drafts: ProjectDraft[], name: (d: ProjectDraft | undefined) => string, answer: (p: Point) => string): Step[] {
  // Under the line from the first draft to now, only the words each changed: those around them are in that line. A clause
  // put in or taken out is in it whole.
  const bare = c.changes.length > 1 && ['changed', 'added', 'removed'].includes(c.net.state);
  const steps = c.changes.map(({ draft, block, unread }): Step => {
    const b = rounds[draft - 1]?.redline.blocks[block];
    const moved = (b?.kind === 'insert' && b.movedFrom !== undefined) || (b?.kind === 'delete' && b.movedTo !== undefined);
    // Where it answers a point of ours, it says so as Our points does ("Draft 3 put it back").
    const answers = c.points.find((p) => p.nextBlock === block && p.next === drafts[draft]);
    const did = moved ? 'moved it' : b?.kind === 'insert' ? 'put it in' : b?.kind === 'delete' ? 'took it out' : 'changed it';
    return {
      key: `d${draft}`,
      at: draft,
      label: answers ? answer(answers) : `${name(drafts[draft])} ${did}`,
      words: b && !moved && (b.kind === 'modify' || !bare) && <Words block={b} bare={bare} />,
      open: { round: draft - 1, block },
      unread,
    };
  });
  for (const p of c.points) {
    steps.push({ key: p.key, at: drafts.indexOf(p.b) + 0.5, label: <OurPoint position={p.position} /> });
    // An answer that changed nothing here, or none yet, has no change to stand for it.
    if (p.nextBlock === undefined) steps.push({ key: `${p.key}:answer`, at: p.next ? drafts.indexOf(p.next) : drafts.length, label: answer(p) });
  }
  return steps.sort((x, y) => x.at - y.at);
}
