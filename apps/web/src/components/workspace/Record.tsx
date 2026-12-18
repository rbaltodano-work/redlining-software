// The Record: the project's history, past the fold under the row of drafts, read as one page rather than a tool at a
// time (2026-12-18). Top to bottom, each part only once it has something to say:
//   where things stand   a sentence: the drafts and days, who sent the latest, what is open and what is unread
//   Open Points          the changes flagged in Triage, with our position on each, and what the next draft did with it
//   Terms Over Time      the figures (money, rates, periods, dates) some round changed, draft by draft
//   Clauses by Round     each numbered clause a round changed, a column per round, and what it touches
//   Reopened Points, Who Wrote What   as they were (HistoryTools)
// Search Every Draft is the box in the head; what it finds shows above the rest while there are words in it.
import {
  clauseOf,
  followUp,
  paragraphHistory,
  reopenedPoints,
  summarizeChanges,
  termsOverTime,
  triageChanges,
  type ChangeSummary,
  type DocumentText,
  type FollowUp,
  type Signal,
  type TermTrack,
} from '@redline/diff-core';
import { ArrowRight, Banknote, CalendarClock, Search, X } from 'lucide-react';
import { useMemo, useState, type CSSProperties, type RefObject } from 'react';
import { formatDay, sideLabel, type Project, type ProjectDraft, type Run } from '../../model.ts';
import { KIND_COLOR } from '../Changes.tsx';
import { ReopenedPoints, SearchDrafts, WhoWroteWhat } from '../HistoryTools.tsx';
import { shortName } from '../TimelinePage.tsx';
import { Segmented, formatCount, plural } from '../ui.tsx';
import { daysBetween, type Round } from './rounds.ts';

interface RecordProps {
  ref: RefObject<HTMLElement | null>;
  /** The fold has been crossed to it: its parts rise in (and can again, once the page is back on the drafts). */
  revealed: boolean;
  project: Project;
  runs: Run[];
  rounds: Round[];
  onOpenPair: (a: ProjectDraft, b: ProjectDraft, block?: number) => void;
  onRestore: (paragraph: number, text: string) => void;
}

const HAS_WORD = /[\p{L}\p{N}]/u;

export function TheRecord({ ref, revealed, project, runs, rounds, onOpenPair, onRestore }: RecordProps) {
  const { drafts } = project;
  const name = (d: ProjectDraft | undefined) => (d ? shortName(d.name, project.name) : '');
  const docs = useMemo(() => drafts.map((d) => d.doc), [drafts]);
  const redlines = useMemo(() => rounds.map((r) => r.redline), [rounds]);
  const openRound = (round: number, block: number) => {
    const r = rounds[round];
    if (r) onOpenPair(r.a, r.b, block);
  };
  const history = { project, docs, redlines, onOpen: openRound };

  const points = useMemo(() => openPointsOf(project, runs, rounds), [project, runs, rounds]);
  const terms = useMemo(() => termsOverTime(docs, redlines), [docs, redlines]);
  const grid = useMemo(() => clausesByRound(rounds, docs), [rounds, docs]);
  const reopened = useMemo(() => (redlines.length >= 2 ? reopenedPoints(docs, redlines).length : 0), [docs, redlines]);
  const [query, setQuery] = useState('');
  const searching = HAS_WORD.test(query);

  return (
    <section className={revealed ? 'tb-record revealed' : 'tb-record'} ref={ref} aria-label="The record">
      <header className="tb-record-head">
        <div className="rc-head-text">
          <h2>The Record</h2>
          <Standing project={project} rounds={rounds} points={points} name={name} />
        </div>
        {rounds.length > 0 && (
          <label className="search rc-search">
            <Search size={16} strokeWidth={1.7} aria-hidden="true" />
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
        )}
      </header>

      <div className="rc-body">
        {rounds.length === 0 ? (
          <p className="rc-waiting">
            The Record fills in from the second draft: what each round changed, the points you push back on and what came of them, and how the figures moved.
          </p>
        ) : (
          <>
            {searching && <SearchDrafts {...history} query={query} />}
            <OpenPoints points={points} name={name} onOpenPair={onOpenPair} />
            {terms.length > 0 && <TermsOverTime terms={terms} onOpen={openRound} />}
            {grid.rows.length > 0 && <ClausesByRound grid={grid} rounds={rounds} name={name} onOpenPair={onOpenPair} />}
            {reopened > 0 && <ReopenedPoints {...history} />}
            <WhoWroteWhat {...history} onRestore={onRestore} />
          </>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- where things stand

function Standing({
  project,
  rounds,
  points,
  name,
}: {
  project: Project;
  rounds: Round[];
  points: OpenPoint[];
  name: (d: ProjectDraft | undefined) => string;
}) {
  const { drafts } = project;
  const first = drafts[0];
  const latest = drafts.at(-1);
  if (!first || !latest) return null;
  const days = daysBetween(first, latest);
  const open = points.filter((p) => p.status !== 'undone').length;
  const unread = rounds.reduce((n, r) => n + r.unseen, 0);
  const from = latest.side === 'ours' ? ', from us' : latest.side === 'theirs' ? ', from them' : '';
  const ball = drafts.length > 1 && latest.side === 'theirs' ? ' The next move is ours.' : drafts.length > 1 && latest.side === 'ours' ? ' Waiting on them.' : '';
  const due = [open > 0 && plural(open, 'open point'), unread > 0 && `${plural(unread, 'change')} not yet read`].filter(Boolean);
  return (
    <p className="rc-standing">
      {plural(drafts.length, 'draft')}
      {days > 0 && ` over ${plural(days, 'day')}`}. {name(latest)} is the latest{from}, dated {formatDay(latest.date.iso)}
      {latest.milestone && <span className="mini-tag">{latest.milestone}</span>}.{ball}
      {due.length > 0 && <span className="rc-standing-due"> {due.join('; ')}.</span>}
    </p>
  );
}

// ---------------------------------------------------------------- Open Points

type Status = 'waiting' | FollowUp['outcome'];

/** A change flagged in Triage (or, for edits that change no words, those flagged in one round together). */
interface OpenPoint {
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

const ORDER: Record<Status, number> = { waiting: 0, kept: 1, changed: 2, undone: 3 };

/** Every change flagged in the project's comparisons, followed into the draft after: open ones first, newest first. */
function openPointsOf(project: Project, runs: Run[], rounds: Round[]): OpenPoint[] {
  const index = new Map(project.drafts.map((d, i) => [d.id, i]));
  const out: OpenPoint[] = [];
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
  return out.sort((x, y) => ORDER[x.status] - ORDER[y.status] || index.get(y.b.id)! - index.get(x.b.id)! || x.block - y.block);
}

const STATUS: Record<Status, { tag: string; label: string }> = {
  waiting: { tag: 'tag orange', label: 'Open' },
  kept: { tag: 'tag red', label: 'Still in' },
  changed: { tag: 'tag blue', label: 'Changed again' },
  undone: { tag: 'tag green', label: 'Resolved' },
};

function OpenPoints({ points, name, onOpenPair }: { points: OpenPoint[]; name: (d: ProjectDraft | undefined) => string; onOpenPair: RecordProps['onOpenPair'] }) {
  const resolved = points.filter((p) => p.status === 'undone').length;
  const open = points.length - resolved;
  return (
    <section className="card details-card">
      <div className="card-head">
        <div>
          <h2>Open Points</h2>
          <div className="card-sub">
            {points.length === 0
              ? 'The changes you flag in Triage, with your position on each'
              : `${plural(open, 'point')} still open${resolved ? `, ${formatCount(resolved)} resolved` : ''}: the changes you flagged, and what the next draft did with each`}
          </div>
        </div>
      </div>
      {points.length === 0 ? (
        <p className="details-empty">Nothing flagged yet. Flag a change in Triage and it collects here with your position, and once the next draft comes in, whether they took it.</p>
      ) : (
        <ul className="history-list rc-points">
          {points.map((p) => {
            const s = p.summary;
            const there = p.next && p.nextBlock !== undefined;
            const why =
              p.status === 'waiting'
                ? 'Waiting on the next draft'
                : p.status === 'kept'
                  ? `${name(p.next)} ${s.kind === 'delete' ? 'left it out' : 'kept it'}`
                  : p.status === 'changed'
                    ? `${name(p.next)} changed it again`
                    : s.kind === 'insert'
                      ? `${name(p.next)} took it out`
                      : s.kind === 'delete'
                        ? `${name(p.next)} put it back`
                        : `${name(p.next)} put it back as it was`;
            return (
              <li key={p.key} className={p.status === 'undone' ? 'rc-resolved' : undefined}>
                <button
                  className="history-row"
                  onClick={() => (there ? onOpenPair(p.b, p.next!, p.nextBlock) : onOpenPair(p.a, p.b, p.block))}
                  title={there ? `Open where ${name(p.next)} changed it` : `Open it in ${name(p.b)}`}
                >
                  <span className={STATUS[p.status].tag}>{p.status === 'kept' && s.kind === 'delete' ? 'Still out' : STATUS[p.status].label}</span>
                  <span className="history-main">
                    <span className="history-title">
                      <span className="details-clause">{p.quiet ? plural(p.quiet, 'edit') + ' that change no words' : (s.clause ?? `Paragraph ${formatCount(s.paragraph)}`)}</span>
                      <span className="history-meta">
                        in {name(p.b)} · {why}
                      </span>
                    </span>
                    {!p.quiet && (
                      <span className="details-words">
                        {s.removed && <del>{s.removed}</del>}
                        {s.removed && s.added && <span aria-hidden="true"> → </span>}
                        {s.added && <ins>{s.added}</ins>}
                      </span>
                    )}
                    {p.position && <span className="rc-position">{p.position}</span>}
                  </span>
                  <ArrowRight className="history-go" size={14} strokeWidth={1.7} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Terms Over Time

/** Figures shown before "Show all". */
const FIRST_TERMS = 8;

function TermsOverTime({ terms, onOpen }: { terms: TermTrack[]; onOpen: (round: number, block: number) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? terms : terms.slice(0, FIRST_TERMS);
  return (
    <section className="card details-card">
      <div className="card-head">
        <div>
          <h2>Terms Over Time</h2>
          <div className="card-sub">The amounts, rates, periods and dates a round changed, as each draft had them</div>
        </div>
      </div>
      <ul className="rc-terms">
        {shown.map((t, i) => {
          // Drafts that had the same figure run together: "Drafts 2–3".
          const runs: { value: string; from: number; to: number; block?: number }[] = [];
          for (const v of t.values) {
            const last = runs.at(-1);
            if (last && v.block === undefined && last.value.replace(/\s+/g, ' ').toLowerCase() === v.value.replace(/\s+/g, ' ').toLowerCase()) last.to = v.draft;
            else runs.push({ value: v.value, from: v.draft, to: v.draft, block: v.block });
          }
          const Icon = t.kind === 'money' ? Banknote : CalendarClock;
          return (
            <li key={`${t.paragraph}:${t.kind}:${i}`}>
              <Icon className="rc-term-icon" size={15} strokeWidth={1.6} aria-label={t.kind === 'money' ? 'Money' : 'Time'} />
              <span className="rc-term-what">
                <span className="details-clause">{t.clause ?? `Paragraph ${formatCount(t.paragraph + 1)}`}</span>
                {t.lead && <span className="rc-term-lead">{t.lead} …</span>}
              </span>
              <ol className="rc-chain">
                {runs.map((r, j) => {
                  const at = r.from === r.to ? `Draft ${formatCount(r.from + 1)}` : `Drafts ${formatCount(r.from + 1)}–${formatCount(r.to + 1)}`;
                  const now = j === runs.length - 1;
                  const body = (
                    <>
                      <span className="rc-value">{r.value}</span>
                      <span className="rc-value-at">{at}</span>
                    </>
                  );
                  return (
                    <li key={r.from} className={now ? 'now' : undefined}>
                      {j > 0 && <ArrowRight className="rc-chain-arrow" size={13} strokeWidth={1.6} aria-hidden="true" />}
                      {r.block !== undefined ? (
                        <button className="rc-step" onClick={() => onOpen(r.from - 1, r.block!)} title={`Open the change in ${at}`}>
                          {body}
                        </button>
                      ) : (
                        <span className="rc-step">{body}</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ul>
      {terms.length > FIRST_TERMS && (
        <div className="table-caption">
          <button className="text-btn" onClick={() => setAll((a) => !a)}>
            {all ? 'Show fewer' : `Show all ${formatCount(terms.length)} figures`}
          </button>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Clauses by Round

type CellKind = 'modify' | 'insert' | 'delete' | 'moved';
interface Cell {
  block: number;
  kind: CellKind;
  /** Changed no words: spacing, quotes, capitals, its number or formatting only. */
  quiet: boolean;
  title: string;
}
interface ClauseRow {
  key: string;
  clause: string;
  cells: (Cell | undefined)[];
  touches: Set<Touch>;
}
type Touch = 'money' | 'time' | 'risk' | 'obligation' | 'definition';
const TOUCH: Record<Touch, string> = { money: 'Money', time: 'Time', risk: 'Risk', obligation: 'Obligation', definition: 'Definition' };
const touchOf = (s: Signal): Touch | null =>
  s.kind === 'modal' ? 'obligation' : s.kind === 'definition' ? 'definition' : s.kind === 'term' ? null : s.kind;

/**
 * Every numbered clause some round changed, with each round's change to it: the clauses of the latest draft in its
 * order, each followed back through the drafts (so a clause renumbered along the way is still one row, under its
 * number now), then clauses a round took out.
 */
function clausesByRound(rounds: Round[], docs: DocumentText[]) {
  const redlines = rounds.map((r) => r.redline);
  const perRound = rounds.map((round) => ({
    summaries: new Map(summarizeChanges(round.redline).map((s) => [s.block, s])),
    signals: new Map(triageChanges(round.redline, round.b.doc).items.map((it) => [it.summary.block, it.signals])),
  }));
  const rows: ClauseRow[] = [];
  const cellOf = (row: ClauseRow, k: number, block: number) => {
    const s = perRound[k]?.summaries.get(block);
    if (!s || row.cells[k]) return;
    const kind: CellKind = s.moved ? 'moved' : s.kind;
    const words = [s.removed && `“${s.removed}”`, s.added && `“${s.added}”`].filter(Boolean).join(' → ');
    row.cells[k] = { block, kind, quiet: Boolean(s.noise), title: `${row.clause}: ${KIND_WORD[kind]}${words ? ` · ${words}` : ''}` };
    for (const sig of perRound[k]!.signals.get(block) ?? []) {
      const t = touchOf(sig);
      if (t) row.touches.add(t);
    }
  };

  docs.at(-1)?.paragraphs.forEach((p, i) => {
    const clause = clauseOf(p.text);
    if (!clause) return;
    const row: ClauseRow = { key: `p${i}`, clause, cells: [], touches: new Set() };
    for (const v of paragraphHistory(docs, redlines, i)) if (v.block !== undefined) cellOf(row, v.draft - 1, v.block);
    if (row.cells.some(Boolean)) rows.push(row);
  });
  rounds.forEach((round, k) =>
    round.redline.blocks.forEach((b, block) => {
      if (b.kind !== 'delete' || b.movedTo !== undefined) return;
      const clause = clauseOf(b.text);
      if (!clause) return;
      const row: ClauseRow = { key: `r${k}:${block}`, clause, cells: [], touches: new Set() };
      // The rounds that changed it before it was taken out, then the one that took it out.
      for (const v of paragraphHistory(docs, redlines, b.originalIndex, k)) if (v.block !== undefined) cellOf(row, v.draft - 1, v.block);
      cellOf(row, k, block);
      rows.push(row);
    }),
  );
  return { rows };
}

const KIND_WORD: Record<CellKind, string> = { modify: 'edited', insert: 'added', delete: 'taken out', moved: 'moved' };
const CELL_COLOR: Record<CellKind, string> = { ...KIND_COLOR, moved: 'var(--t-purple-dot)' };

/** Clauses shown before "Show all". */
const FIRST_ROWS = 12;

function ClausesByRound({
  grid,
  rounds,
  name,
  onOpenPair,
}: {
  grid: ReturnType<typeof clausesByRound>;
  rounds: Round[];
  name: (d: ProjectDraft | undefined) => string;
  onOpenPair: RecordProps['onOpenPair'];
}) {
  const [busyOnly, setBusyOnly] = useState(false);
  const [all, setAll] = useState(false);
  const busy = (r: ClauseRow) => r.cells.filter((c) => c && !c.quiet).length > 1;
  const rows = grid.rows.filter((r) => !busyOnly || busy(r));
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);
  const style = { '--rounds': rounds.length } as CSSProperties;
  return (
    <section className="card details-card">
      <div className="card-head">
        <div>
          <h2>Clauses by Round</h2>
          <div className="card-sub">Every numbered clause a round changed, in the order of the latest draft; in play: changed in more than one round. Open a change from its square.</div>
        </div>
        {rounds.length > 1 && (
          <Segmented
            label="Which clauses"
            options={[
              { id: 'all', label: 'All' },
              { id: 'busy', label: 'In play' },
            ]}
            value={busyOnly ? 'busy' : 'all'}
            onChange={(id) => setBusyOnly(id === 'busy')}
          />
        )}
      </div>
      <div className="rc-grid-wrap">
        <table className="rc-grid" style={style}>
          <thead>
            <tr>
              <th scope="col" className="rc-grid-clause">
                Clause
              </th>
              {rounds.map((r, k) => (
                <th key={k} scope="col" className="rc-grid-round" title={`${name(r.a)} → ${name(r.b)}`}>
                  <span className="rc-round-n">{formatCount(k + 2)}</span>
                  <span className={r.b.side ? `rc-round-side ${r.b.side}` : 'rc-round-side'}>{sideLabel(r.b.side) ?? ' '}</span>
                </th>
              ))}
              <th scope="col" className="rc-grid-touches">
                Touches
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.key}>
                <th scope="row" className="rc-grid-clause">
                  <span className="details-clause">{row.clause}</span>
                </th>
                {rounds.map((r, k) => {
                  const c = row.cells[k];
                  return (
                    <td key={k} className="rc-grid-round">
                      {c ? (
                        <button
                          className={c.quiet ? 'rc-cell quiet' : 'rc-cell'}
                          style={{ '--c': CELL_COLOR[c.kind] } as CSSProperties}
                          onClick={() => onOpenPair(r.a, r.b, c.block)}
                          title={c.title}
                          aria-label={`${c.title}, in Draft ${formatCount(k + 2)}`}
                        />
                      ) : (
                        <span className="rc-cell none" aria-hidden="true" />
                      )}
                    </td>
                  );
                })}
                <td className="rc-grid-touches">
                  {[...row.touches].map((t) => (
                    <span key={t} className={`rc-touch ${t}`}>
                      {TOUCH[t]}
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rc-grid-foot">
        <ul className="rc-key" aria-label="What the squares mean">
          {(['modify', 'insert', 'delete', 'moved'] as CellKind[]).map((k) => (
            <li key={k} style={{ '--c': CELL_COLOR[k] } as CSSProperties}>
              {KIND_WORD[k].charAt(0).toUpperCase() + KIND_WORD[k].slice(1)}
            </li>
          ))}
          <li className="quiet">No words changed</li>
        </ul>
        {rows.length > FIRST_ROWS && (
          <button className="text-btn" onClick={() => setAll((a) => !a)}>
            {all ? 'Show fewer' : `Show all ${formatCount(rows.length)} clauses`}
          </button>
        )}
      </div>
      {rows.length === 0 && <p className="details-empty">No clause has changed in more than one round yet.</p>}
    </section>
  );
}
