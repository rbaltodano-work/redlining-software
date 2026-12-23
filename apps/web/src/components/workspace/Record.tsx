// The Record: where the deal stands, past the fold under the row of drafts. One table and nothing around it: each clause
// some round changed, what the first draft said, what the latest says in its place, and the drafts that changed it. What
// changed is marked as in Compare (taken out red and struck, put in green, moved purple) and the words around it are
// grey, so a line says what happened without being opened; there is no other colour, and nothing to point at to learn more.
//   the head       whose move it is, or what there is to read; a sentence of the facts; the way in to what is unread
//   the views      All changes, To read and Figures: the same table, fewer clauses; and Our points (flagged in Triage), an
//                  outline by what became of each (PointsOutline.tsx)
//   a clause       opens its wording in every draft under it: pointed at one, that draft's page comes over from the
//                  pile (reach.ts); clicked, the page grows into Compare there (Read, for the first). Any wording is a click from going back in;
//                  a draft's number opens what that draft did to it in Compare; a point we made stands under the
//                  wording, with its answer
// Beside it the project's name, as over the row, and its drafts in a pile (Pile.tsx), which stay as the table scrolls.
// The search box looks through every draft; what it finds takes the table's place while there are words in it.
import {
  clauseLedger,
  followUp,
  paragraphHistory,
  sinceFirst,
  summarizeChanges,
  termsOverTime,
  whatStuck,
  type ChangeSummary,
  type FollowUp,
  type Ledger,
  type LedgerRow,
  type NetChange,
  type NetPart,
} from '@redline/diff-core';
import { ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { formatDay, type Project, type ProjectDraft, type Run } from '../../model.ts';
import { ClauseHistory, SearchDrafts, type OpenDraftAt } from '../HistoryTools.tsx';
import { EditableName } from '../ProjectHeader.tsx';
import { TabIndicator } from '../TabIndicator.tsx';
import { shortName } from '../TimelinePage.tsx';
import { formatCount, plural } from '../ui.tsx';
import { ClauseOutline } from './ClauseOutline.tsx';
import { Pile } from './Pile.tsx';
import { PointsOutline } from './PointsOutline.tsx';
import { useRegroup } from './regroup.ts';
import { daysBetween, type Round } from './rounds.ts';

interface RecordProps {
  ref: RefObject<HTMLElement | null>;
  /** What the fold brings in (the name and everything beside it), and the pile, which the pages fly to. */
  parts: { name: RefObject<HTMLHeadingElement | null>; main: RefObject<HTMLDivElement | null>; pile: RefObject<HTMLDivElement | null> };
  /** The fold has been crossed to it: its parts rise in (and can again, once the page is back on the drafts). */
  revealed: boolean;
  /** Come back to with Esc: it stands as it was left, and nothing rises in. */
  resumed: boolean;
  place: RecordPlace;
  project: Project;
  runs: Run[];
  rounds: Round[];
  onRename: (name: string) => void;
  /** A draft at one of its paragraphs: what it changed there, in Compare, or the first draft in Read. */
  onOpenAt: OpenDraftAt;
  onOpenPair: (a: ProjectDraft, b: ProjectDraft, block?: number) => void;
  onRestore: (paragraph: number, text: string) => void;
}

/** How a project's Record stands, kept up to date as it is used, so Esc out of a draft opened from it finds it as it was. */
export interface RecordPlace {
  /** The page is on the Record, not on the drafts. */
  on: boolean;
  /** How far down it is scrolled (px past its top). */
  past: number;
  view: string;
  query: string;
  /** The view whose table this is about: every clause shown, past the first few, and the one unfolded. */
  table: string;
  all: boolean;
  open: string | null;
}

type Name = (d: ProjectDraft | undefined) => string;

/** While the outline is being tried: the table it stands in for, with ?table in the address. */
const TABLE = new URLSearchParams(window.location.search).has('table');

const HAS_WORD = /[\p{L}\p{N}]/u;
/** Clauses shown before "Show all", which is only offered for more than a few others. */
const FIRST_ROWS = 20;
const A_FEW = 5;
/** Places shown in a clause that changed in many; its wording in full is a click away. */
const FIRST_EDITS = 3;

export function TheRecord({ ref, parts, revealed, resumed, place, project, runs, rounds, onRename, onOpenAt, onOpenPair, onRestore }: RecordProps) {
  const { drafts } = project;
  const name: Name = (d) => (d ? (d.label ?? shortName(d.name, project.name)) : '');
  const docs = useMemo(() => drafts.map((d) => d.doc), [drafts]);
  const redlines = useMemo(() => rounds.map((r) => r.redline), [rounds]);
  const openRound = (round: number, block: number) => {
    const r = rounds[round];
    if (r) onOpenPair(r.a, r.b, block);
  };
  const history = { project, docs, redlines, onOpen: openRound };

  const points = useMemo(() => pointsOf(project, runs, rounds), [project, runs, rounds]);
  const ledger = useMemo(() => clauseLedger(docs, redlines), [docs, redlines]);
  const clauses = useMemo(() => {
    const figures = new Set(termsOverTime(docs, redlines).map((t) => t.paragraph));
    const seen = rounds.map((r) => new Set(runs.find((x) => x.originalId === r.a.id && x.revisedId === r.b.id)?.seen));
    return ledger.rows.map(
      (row): Clause => ({
        key: row.key,
        label: row.clause ?? `Paragraph ${formatCount(row.number)}`,
        paragraph: row.paragraph,
        net: sinceFirst(docs, redlines, row),
        changes: row.cells.flatMap((c, draft) => (c?.block === undefined ? [] : [{ draft, block: c.block, unread: !seen[draft - 1]!.has(c.block) }])),
        points: points.filter((p) => isIn(p, row, docs, redlines, drafts)),
        figure: row.paragraph !== null && figures.has(row.paragraph),
      }),
    );
  }, [docs, redlines, ledger, points, rounds, runs, drafts]);

  const [chosen, setChosen] = useState(place.view);
  // Come back to from a draft opened in To read, which read the change: its clause stays, unfolded as it was left, until
  // another view is chosen. It isn't counted.
  const [kept, setKept] = useState(place.table === 'unread' ? place.open : null);
  const unread = clauses.filter((c) => c.changes.some((x) => x.unread));
  const figures = clauses.filter((c) => c.figure);
  const views: { key: string; label: string; rows: Clause[]; count: number }[] = [
    { key: 'all', label: 'All changes', rows: clauses, count: clauses.length },
    { key: 'unread', label: 'To read', rows: clauses.filter((c) => c.key === kept || unread.includes(c)), count: unread.length },
    { key: 'points', label: 'Our points', rows: [], count: points.length },
    { key: 'figures', label: 'Figures', rows: figures, count: figures.length },
  ].filter((v) => v.key === 'all' || v.count > 0 || v.rows.length > 0);
  // A view with nothing left in it (the last change read) gives way to the whole.
  const view = views.find((v) => v.key === chosen) ?? views[0]!;

  const shown = useRef<HTMLDivElement>(null);
  const regroup = useRegroup(shown, view.key);
  const choose = (key: string) => {
    if (key !== view.key) {
      regroup();
      setKept(null);
    }
    setChosen(key);
    setQuery('');
  };

  const [query, setQuery] = useState(place.query);
  useEffect(() => void Object.assign(place, { view: chosen, query }), [place, chosen, query]);
  const searching = HAS_WORD.test(query);
  const outline = view.key === 'points';
  // The table a search or the outline takes the place of comes back with everything folded.
  useEffect(() => void ((searching || outline) && Object.assign(place, { all: false, open: null })), [place, searching, outline]);
  const { headline, standing } = standingOf(project, rounds, points, ledger, name);
  // The latest round with anything left to read.
  const next = rounds.findLast((r) => r.unseen > 0);

  return (
    <section className={['tb-record', revealed && 'revealed', resumed && 'resumed'].filter(Boolean).join(' ')} ref={ref} aria-label="The record">
      <div className="rc-side">
        <h2 className="tb-title" ref={parts.name}>
          <EditableName name={project.name} onRename={onRename} />
        </h2>
        <Pile ref={parts.pile} drafts={drafts} name={name} carried={revealed} />
      </div>
      <div className="rc-main" ref={parts.main}>
        <header className="tb-record-head">
          <div className="rc-head-text">
            <h3>{headline}</h3>
            <p className="rc-standing">{standing}</p>
          </div>
          {next && (
            <button className="btn primary" onClick={() => onOpenPair(next.a, next.b)}>
              Review {name(next.b)}
            </button>
          )}
        </header>

        {rounds.length > 0 && (
          <div className="rc-body">
            <div className="rc-bar">
              <nav className="tabs rc-views" aria-label="Which clauses to show">
                {views.map((v) => (
                  <button key={v.key} className={v === view ? 'tab active' : 'tab'} aria-current={v === view ? 'page' : undefined} onClick={() => choose(v.key)}>
                    {v.label} <span className="rc-count">{formatCount(v.count)}</span>
                  </button>
                ))}
                <TabIndicator active={`${view.key}:${views.length}`} />
              </nav>
              <label className="rc-search">
                <Search size={15} strokeWidth={1.7} aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                  placeholder="Search every draft"
                  aria-label="Words to look for in every draft"
                />
                {query && (
                  <button className="rc-search-clear" onClick={() => setQuery('')} aria-label="Clear the search">
                    <X size={14} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                )}
              </label>
            </div>
            {searching ? (
              <SearchDrafts {...history} query={query} />
            ) : (
              <div className="rc-view" ref={shown}>
                {outline ? (
                  <PointsOutline
                    points={points}
                    runs={runs}
                    rounds={rounds}
                    name={name}
                    answer={(p) => answerOf(p, name)}
                    clauseOf={(p) => clauses.find((c) => c.points.includes(p))?.key ?? p.key}
                    onOpenPair={onOpenPair}
                  />
                ) : !TABLE ? (
                  <ClauseOutline
                    key={view.key}
                    place={place}
                    view={view.key}
                    rows={view.rows}
                    rounds={rounds}
                    drafts={drafts}
                    name={name}
                    answer={(p) => answerOf(p, name)}
                    onOpen={openRound}
                    wording={(paragraph) => <ClauseHistory {...history} paragraph={paragraph} onOpenAt={onOpenAt} onRestore={onRestore} />}
                    foot={view.key === 'all' ? footOf(ledger, name(drafts[0])) : ''}
                  />
                ) : (
                  <Clauses
                    key={view.key}
                    place={place}
                    view={view.key}
                    rows={view.rows}
                    drafts={drafts}
                    name={name}
                    onOpen={openRound}
                    onOpenPair={onOpenPair}
                    wording={(paragraph) => <ClauseHistory {...history} paragraph={paragraph} onOpenAt={onOpenAt} onRestore={onRestore} />}
                    foot={view.key === 'all' ? footOf(ledger, name(drafts[0])) : ''}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- the table

/** A line of the table. */
export interface Clause {
  key: string;
  label: string;
  /** Its place in the latest draft; null once taken out. */
  paragraph: number | null;
  /** What it said at first and says now. */
  net: NetChange;
  /** The drafts that changed it, by index, and where. */
  changes: { draft: number; block: number; unread: boolean }[];
  points: Point[];
  /** Some round changed an amount, a rate, a period or a date in it. */
  figure: boolean;
}

function Clauses({
  place,
  view,
  rows,
  drafts,
  name,
  onOpen,
  onOpenPair,
  wording,
  foot,
}: {
  place: RecordPlace;
  view: string;
  rows: Clause[];
  drafts: ProjectDraft[];
  name: Name;
  onOpen: (round: number, block: number) => void;
  onOpenPair: RecordProps['onOpenPair'];
  wording: (paragraph: number) => ReactNode;
  foot: string;
}) {
  // Unfolded already as the table comes up: its wording is just there, without rising in.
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
  const long = rows.length > FIRST_ROWS + A_FEW;
  const shown = all || !long ? rows : rows.slice(0, FIRST_ROWS);
  const first = drafts[0]!;
  const latest = drafts.at(-1)!;

  if (rows.length === 0) return <p className="rc-none">No draft has changed any words yet.</p>;
  return (
    <>
      <div className="rc-table" role="table" aria-label="Each clause at first and now">
        <div role="rowgroup">
          <div className="rc-line rc-heads" role="row">
            <span role="columnheader">Clause</span>
            {[first, latest].map((d) => (
              <span role="columnheader" key={d.id}>
                <b>{name(d)}</b> {formatDay(d.date.iso)}
              </span>
            ))}
            <span role="columnheader">Changed in draft</span>
          </div>
        </div>
        {shown.map((c) => {
          const isOpen = open === c.key;
          const { paragraph } = c;
          const opens = paragraph !== null;
          const unread = c.changes.some((x) => x.unread);
          // The whole line opens it, for the pointer; the clause's name is the button. Words being selected don't.
          const press = (e: MouseEvent) => {
            if (opens && !(e.target as Element).closest('button') && !window.getSelection()?.toString()) toggle(c.key);
          };
          return (
            <div role="rowgroup" className="rc-clause" key={c.key}>
              <div className={opens ? 'rc-line opens' : 'rc-line'} role="row" onClick={press}>
                <span role="rowheader" className={unread ? 'rc-name unread' : 'rc-name'}>
                  {opens ? (
                    <button aria-expanded={isOpen} title="Its wording in every draft" onClick={() => toggle(c.key)}>
                      {c.label}
                    </button>
                  ) : (
                    c.label
                  )}
                  {unread && <span className="sr-only"> (not yet read)</span>}
                </span>
                <Wording net={c.net} first={name(first)} latest={name(latest)} />
                <span role="cell" className="rc-drafts">
                  {c.changes.map((x) => (
                    <button
                      key={x.draft}
                      className={x.unread ? 'unread' : undefined}
                      onClick={() => onOpen(x.draft - 1, x.block)}
                      title={`What ${name(drafts[x.draft])} changed`}
                      aria-label={`What ${name(drafts[x.draft])} changed in ${c.label}${x.unread ? ', not yet read' : ''}`}
                    >
                      {x.draft + 1}
                    </button>
                  ))}
                </span>
                {opens && <ChevronDown className={isOpen ? 'rc-chevron open' : 'rc-chevron'} size={15} strokeWidth={1.6} aria-hidden="true" />}
                {c.points.length > 0 && (
                  <span role="cell" className="rc-points">
                    {c.points.map((p) => (
                      <PointLine key={p.key} point={p} name={name} onOpenPair={onOpenPair} />
                    ))}
                  </span>
                )}
              </div>
              {opens && (
                <div className={isOpen ? 'fold' : 'fold out'} aria-hidden={!isOpen} inert={!isOpen}>
                  <div className="fold-inner">{opened.has(c.key) && <div className={c.key === there ? 'rc-wording there' : 'rc-wording'}>{wording(paragraph)}</div>}</div>
                </div>
              )}
            </div>
          );
        })}
      </div>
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

/** What a clause said at first and says now: a line for each place it differs. */
function Wording({ net, first, latest }: { net: NetChange; first: string; latest: string }) {
  const edits = net.edits.slice(0, FIRST_EDITS);
  const more = net.edits.length - edits.length;
  const moved = net.state === 'moved';
  const side = (at: 'first' | 'now', instead: string | null) => (
    <span role="cell" className={`rc-words ${at}`}>
      {/* Said here only where the two stand one over the other, without the table's headings. */}
      <span className="rc-when">{at === 'first' ? first : latest}</span>
      {instead ? (
        <span className={moved ? 'rc-instead moved' : 'rc-instead'}>{instead}</span>
      ) : (
        edits.map((e, i) => (
          <span key={i} className="rc-edit">
            <Parts parts={e[at]} mark={at === 'first' ? 'del' : 'ins'} />
          </span>
        ))
      )}
      {at === 'now' && more > 0 && <span className="rc-instead">and {plural(more, 'more change')}</span>}
    </span>
  );
  return (
    <>
      {side('first', net.state === 'added' || net.state === 'passing' ? `Not in ${first}` : null)}
      {side('now', net.state === 'removed' ? 'Taken out' : net.state === 'passing' ? 'Put in, then taken out' : net.state === 'same' ? `Back as in ${first}` : moved ? 'Moved, its words the same' : null)}
    </>
  );
}

/** The words, those that changed marked; the spaces at a mark's ends stay outside it. */
const Parts = ({ parts, mark: Mark }: { parts: NetPart[]; mark: 'del' | 'ins' }) =>
  parts.map((p, i) => {
    if (!p.changed) return <span key={i}>{p.text}</span>;
    const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(p.text)!;
    return (
      <span key={i}>
        {before}
        <Mark>{words}</Mark>
        {after}
      </span>
    );
  });

function footOf(ledger: Ledger, first: string): string {
  const unit = ledger.numbered ? 'clause' : 'paragraph';
  return [
    ledger.unchanged > 0 && `${plural(ledger.unchanged, `other ${unit}`)} ${ledger.unchanged === 1 ? 'reads' : 'read'} as in ${first}.`,
    ledger.wordless > 0 && `${plural(ledger.wordless, 'edit')} changed no words.`,
  ]
    .filter(Boolean)
    .join(' ');
}

// ---------------------------------------------------------------- where things stand

/** The headline, and the sentence under it: whose draft is the latest, and how each side's changes have held. */
function standingOf(project: Project, rounds: Round[], points: Point[], ledger: Ledger, name: Name): { headline: string; standing: string } {
  const { drafts } = project;
  const first = drafts[0];
  const latest = drafts.at(-1);
  if (!first || !latest || rounds.length === 0) {
    return { headline: 'One draft so far.', standing: 'From the second draft on, this sets what each clause said at first beside what it says now.' };
  }
  const open = points.filter((p) => p.status !== 'undone').length;
  const unread = rounds.reduce((n, r) => n + r.unseen, 0);
  const headline =
    latest.milestone === 'Signed'
      ? 'Signed.'
      : latest.side === 'theirs'
        ? 'The next move is ours.'
        : latest.side === 'ours'
          ? 'Waiting on them.'
          : unread > 0
            ? `${plural(unread, 'change')} to read.`
            : open > 0
              ? `${plural(open, 'point')} open.`
              : 'Every change is read.';

  const days = daysBetween(first, latest);
  const from = latest.side === 'theirs' ? 'came from them' : latest.side === 'ours' ? 'is ours' : 'is the latest';
  const milestone = latest.milestone && latest.milestone !== 'Signed' ? ` (${latest.milestone})` : '';
  // Of the clauses each side changed before the latest draft, how many still read as it left them.
  const stuck = whatStuck(ledger, drafts.length);
  const held = (side: 'ours' | 'theirs') => {
    const of = stuck.filter((s) => drafts[s.draft]?.side === side);
    const changed = of.reduce((n, s) => n + s.changed, 0);
    return changed > 0 ? `${formatCount(changed - of.reduce((n, s) => n + s.since.length, 0))} of ${side === 'ours' ? 'our' : 'their'} ${formatCount(changed)}` : null;
  };
  const sides = [held('ours'), held('theirs')].filter(Boolean);
  return {
    headline,
    standing: [
      `${name(latest)}${milestone} ${from}, dated ${formatDay(latest.date.iso)}${days > 0 ? `, ${plural(days, 'day')} after the first` : ''}.`,
      sides.length > 0 && `Of the changes made before it, ${sides.join(' and ')} still stand.`,
    ]
      .filter(Boolean)
      .join(' '),
  };
}

// ---------------------------------------------------------------- our points

type Status = 'waiting' | FollowUp['outcome'];

/** A change flagged in Triage (or, for edits that change no words, those flagged in one round together). */
export interface Point {
  key: string;
  /** The round it was flagged in. */
  a: ProjectDraft;
  b: ProjectDraft;
  block: number;
  summary: ChangeSummary;
  /** For edits that change no words: how many. */
  quiet?: number;
  position: string;
  /** What the draft after `b` did with it, or `waiting` while there is none. */
  status: Status;
  next?: ProjectDraft;
  /** Where the draft after `b` changed it, in that round. */
  nextBlock?: number;
}

/** Every change flagged in the project's comparisons, followed into the draft after, in the order of the drafts. */
function pointsOf(project: Project, runs: Run[], rounds: Round[]): Point[] {
  const index = new Map(project.drafts.map((d, i) => [d.id, i]));
  const out: Point[] = [];
  for (const run of runs) {
    const flags = (run.triage ?? []).filter((m) => m.mark === 'flag');
    const ai = index.get(run.originalId);
    const bi = index.get(run.revisedId);
    if (run.projectId !== project.id || flags.length === 0 || ai === undefined || bi === undefined || ai >= bi) continue;
    const a = project.drafts[ai]!;
    const b = project.drafts[bi]!;
    const after = rounds[bi]; // b against the draft after it
    const summaries = new Map(summarizeChanges(run.redline).map((s) => [s.block, s]));
    const follow = (block: number) => (after ? followUp(run.redline, block, after.redline) : null);
    const quiet: { block: number; note?: string; summary: ChangeSummary }[] = [];
    for (const m of flags) {
      const summary = summaries.get(m.block);
      if (!summary) continue;
      if (summary.noise) {
        quiet.push({ block: m.block, note: m.note, summary });
        continue;
      }
      const f = follow(m.block);
      out.push({ key: `${run.id}:${m.block}`, a, b, block: m.block, summary, position: m.note ?? '', status: after ? (f?.outcome ?? 'kept') : 'waiting', next: after?.b, nextBlock: f?.block });
    }
    if (quiet.length > 0) {
      const outcomes = quiet.map((q) => follow(q.block)?.outcome ?? 'kept');
      const status: Status = !after ? 'waiting' : outcomes.every((o) => o === 'undone') ? 'undone' : outcomes.includes('kept') ? 'kept' : 'changed';
      const first = quiet[0]!;
      out.push({ key: `${run.id}:quiet`, a, b, block: first.block, summary: first.summary, quiet: quiet.length, position: quiet.find((q) => q.note)?.note ?? '', status, next: after?.b });
    }
  }
  return out.sort((x, y) => index.get(x.b.id)! - index.get(y.b.id)! || x.block - y.block);
}

/** Whether a point is about the clause a row follows. */
function isIn(p: Point, row: LedgerRow, docs: Project['drafts'][number]['doc'][], redlines: Round['redline'][], drafts: ProjectDraft[]): boolean {
  if (p.quiet) return false;
  const at = drafts.indexOf(p.b);
  if (drafts.indexOf(p.a) === at - 1) return row.cells[at]?.block === p.block;
  // Flagged comparing drafts further apart: the row whose paragraph it was in the later of them.
  if (row.paragraph === null || p.summary.kind === 'delete') return false;
  return paragraphHistory(docs, redlines, row.paragraph).some((v) => v.draft === at && v.paragraph === p.summary.paragraph - 1);
}

/** What the next draft did about a point. */
function answerOf(p: Point, name: Name): string {
  const { kind } = p.summary;
  if (p.status === 'waiting') return 'No answer yet';
  if (p.status === 'kept') return `${name(p.next)} ${kind === 'delete' ? 'left it out' : 'kept it'}`;
  if (p.status === 'changed') return `${name(p.next)} changed it`;
  return `${name(p.next)} ${kind === 'insert' ? 'took it out' : 'put it back'}`;
}

/** "Our point on Draft 2: 42 is the most we can accept. Draft 3 changed it." The answer opens where it was given. */
function PointLine({ point: p, name, onOpenPair }: { point: Point; name: Name; onOpenPair: RecordProps['onOpenPair'] }) {
  const answered = p.next && p.nextBlock !== undefined;
  const position = p.position.trim();
  return (
    <span className="rc-point">
      Our point on {name(p.b)}
      {position ? `: ${/[.!?…]$/.test(position) ? position : `${position}.`}` : '.'}{' '}
      <button className="text-btn" onClick={() => (answered ? onOpenPair(p.b, p.next!, p.nextBlock) : onOpenPair(p.a, p.b, p.block))}>
        {answerOf(p, name)}
      </button>
    </span>
  );
}
