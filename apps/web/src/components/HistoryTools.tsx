// The project's history read the way Git reads a repository's, below the timeline on Home (ProjectDetails):
//   Reopened Points       changes that undo an earlier round's (a revert), settled points first
//   Search Every Draft    the rounds where some words came in or went out (git log -S)
//   Drafts and Milestones who sent each draft, and the point the deal reached with it (tags)
//   Who Wrote What        each clause of the latest draft with the draft its wording is from (git blame); opened, its
//                         wording in every draft (git log -L), any earlier wording a click from going back in
// The engine does the reading (diff-core history.ts); these show it.
import {
  diffWords,
  paragraphHistory,
  provenance,
  reopenedPoints,
  searchHistory,
  type DocumentText,
  type Redline,
  type Version,
} from '@redline/diff-core';
import { ArrowRight, ChevronDown, Flag, RotateCcw, Search } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type CSSProperties, type MouseEvent } from 'react';
import { MILESTONES, formatDay, sideLabel, type DraftSide, type Project, type ProjectDraft } from '../model.ts';
import { shortName } from './TimelinePage.tsx';
import { Segmented, formatCount, plural } from './ui.tsx';

interface HistoryProps {
  project: Project;
  /** Each draft's text, in order, and each round: `redlines[k]` compares draft k with draft k + 1. */
  docs: DocumentText[];
  redlines: Redline[];
  /** Opens round `round` (drafts[round] against drafts[round + 1]) at one of its changes. */
  onOpen: (round: number, block: number) => void;
}

const useNames = (project: Project) => (d: ProjectDraft | undefined) => (d ? (d.label ?? shortName(d.name, project.name)) : '');

/** "Draft 3 (Them)": a draft's name, with its side once known. With `onOpenAt`, the name opens it. */
function DraftRef({ draft, name, onOpenAt }: { draft: ProjectDraft | undefined; name: string; onOpenAt?: () => void }) {
  const side = sideLabel(draft?.side);
  return (
    <span className="history-draft">
      {onOpenAt ? (
        <button type="button" className="history-read" onClick={onOpenAt}>
          {name}
        </button>
      ) : (
        name
      )}
      {side && <span className={`side-tag ${draft!.side}`}>{side}</span>}
    </span>
  );
}

// ---------------------------------------------------------------- Reopened Points

export function ReopenedPoints({ project, docs, redlines, onOpen }: HistoryProps) {
  const name = useNames(project);
  // Settled points reopened first (the ones a reader would miss), then answers to the round before; latest first.
  const points = useMemo(
    () => reopenedPoints(docs, redlines).sort((a, b) => Number(b.settled) - Number(a.settled) || b.round - a.round),
    [docs, redlines],
  );
  if (redlines.length < 2) return null;
  const settled = points.filter((p) => p.settled).length;
  return (
    <section className="card details-card">
      <div className="card-head">
        <div>
          <h2>Reopened Points</h2>
          <div className="card-sub">
            {points.length === 0
              ? 'Changes that undo an earlier round’s show here'
              : `${plural(points.length, 'change')} undoing an earlier round${settled ? `, ${formatCount(settled)} of a point that had looked settled` : ''}`}
          </div>
        </div>
      </div>
      {points.length === 0 ? (
        <p className="details-empty">No draft has put back words an earlier one took out, or taken out words an earlier one put in.</p>
      ) : (
        <ul className="history-list">
          {points.map((p) => {
            const into = project.drafts[p.round + 1];
            const undone = project.drafts[p.undoes + 1];
            return (
              <li key={`${p.round}:${p.block}`}>
                <button className="history-row" onClick={() => onOpen(p.round, p.block)}>
                  <span className={p.settled ? 'tag orange' : 'tag'}>{p.settled ? 'Reopened' : 'Pushed back'}</span>
                  <span className="history-main">
                    <span className="history-title">
                      <span className="details-clause">{p.clause ?? `Paragraph ${formatCount(p.paragraph + 1)}`}</span>
                      <span className="history-meta">
                        <DraftRef draft={into} name={name(into)} /> undoes <DraftRef draft={undone} name={name(undone)} />
                      </span>
                    </span>
                    <span className="details-words">
                      {p.removed && <del>{p.removed}</del>}
                      {p.removed && p.restored && <span aria-hidden="true"> → </span>}
                      {p.restored && <ins>{p.restored}</ins>}
                      <span className="history-why">
                        {p.restored && p.removed
                          ? ` Back to ${name(project.drafts[p.undoes])}’s wording.`
                          : p.restored
                            ? ` Put back after ${name(undone)} took it out.`
                            : ` Taken out after ${name(undone)} put it in.`}
                      </span>
                    </span>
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

// ---------------------------------------------------------------- Search Every Draft

/** With `query` given, the words come from a box elsewhere (the Record's head) and the card shows only what it found. */
export function SearchDrafts({ project, docs, redlines, onOpen, query: given }: HistoryProps & { query?: string }) {
  const name = useNames(project);
  const [own, setQuery] = useState('');
  const query = given ?? own;
  const q = useDeferredValue(query);
  const result = useMemo(() => searchHistory(docs, redlines, q), [docs, redlines, q]);
  const searching = /[\p{L}\p{N}]/u.test(q);
  const max = Math.max(1, ...result.counts);
  return (
    <section className="card details-card">
      <div className="card-head">
        <div>
          <h2>{given === undefined ? 'Search Every Draft' : `“${query.trim()}” in Every Draft`}</h2>
          <div className="card-sub">Which draft brought some words in, and which took them out</div>
        </div>
      </div>
      {given === undefined && (
      <div className="history-search">
        <label className="search">
          <Search size={16} strokeWidth={1.7} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Words to look for: consequential loss, $9,000, Business Day"
            aria-label="Words to look for in every draft"
          />
        </label>
      </div>
      )}
      {searching && (
        <>
          <ol className="history-counts" aria-label="How many times in each draft">
            {project.drafts.map((d, i) => (
              <li key={d.id} className={result.counts[i] ? 'has' : undefined}>
                <span className="history-count-bar" aria-hidden="true">
                  <span style={{ height: `${((result.counts[i] ?? 0) / max) * 100}%` }} />
                </span>
                <span className="history-count-n">{formatCount(result.counts[i] ?? 0)}</span>
                <span className="history-count-name">{name(d)}</span>
              </li>
            ))}
          </ol>
          {result.hits.length === 0 ? (
            <p className="details-empty">
              {result.counts.every((n) => n === 0)
                ? 'Not in any draft.'
                : `In every draft as in ${name(project.drafts[result.counts.findIndex((n) => n > 0)])}: no round brought them in or took them out.`}
            </p>
          ) : (
            <ul className="history-list">
              {result.hits.map((h) => {
                const into = project.drafts[h.round + 1];
                return (
                  <li key={`${h.round}:${h.block}`}>
                    <button className="history-row" onClick={() => onOpen(h.round, h.block)}>
                      <span className={h.kind === 'added' ? 'tag green' : 'tag red'}>{h.kind === 'added' ? 'Put in' : 'Taken out'}</span>
                      <span className="history-main">
                        <span className="history-title">
                          <span className="details-clause">{h.clause ?? `Paragraph ${formatCount(h.paragraph + 1)}`}</span>
                          <span className="history-meta">
                            in <DraftRef draft={into} name={name(into)} />
                            {into && ` · ${formatDay(into.date.iso)}`}
                          </span>
                        </span>
                        <span className="history-excerpt">
                          {h.before}
                          <mark className={h.kind}>{h.match}</mark>
                          {h.after}
                        </span>
                      </span>
                      <ArrowRight className="history-go" size={14} strokeWidth={1.7} aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- Drafts and Milestones

const SIDES: { id: DraftSide | 'none'; label: string }[] = [
  { id: 'none', label: 'Not set' },
  { id: 'ours', label: 'Us' },
  { id: 'theirs', label: 'Them' },
];

export function DraftSides({
  project,
  onSetDraft,
}: {
  project: Project;
  /** Sets who sent a draft, or its milestone (empty: none). */
  onSetDraft: (draftId: number, info: { side?: DraftSide | null; milestone?: string }) => void;
}) {
  const name = useNames(project);
  return (
    <section className="card table-card details-card">
      <div className="card-head">
        <div>
          <h2>Drafts and Milestones</h2>
          <div className="card-sub">Who sent each draft, and where the deal stood with it: milestones show on the timeline</div>
        </div>
      </div>
      <table className="table history-sides">
        <thead>
          <tr>
            <th>Draft</th>
            <th>Dated</th>
            <th>Sent by</th>
            <th>Milestone</th>
          </tr>
        </thead>
        <tbody>
          {[...project.drafts].reverse().map((d) => (
            <tr key={d.id}>
              <td>
                <strong>{name(d)}</strong>
              </td>
              <td>{formatDay(d.date.iso)}</td>
              <td>
                <Segmented
                  label={`Who sent ${name(d)}`}
                  options={SIDES}
                  value={d.side ?? 'none'}
                  onChange={(id) => onSetDraft(d.id, { side: id === 'none' ? null : id })}
                />
              </td>
              <td>
                <MilestoneField value={d.milestone ?? ''} label={`Milestone for ${name(d)}`} onChange={(m) => onSetDraft(d.id, { milestone: m })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** A milestone typed in, saved on Enter or leaving the field; while it's empty and in use, the usual ones to pick. */
function MilestoneField({ value, label, onChange }: { value: string; label: string; onChange: (m: string) => void }) {
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const commit = (m: string) => {
    const v = m.trim();
    setText(v);
    if (v !== value) onChange(v);
  };
  return (
    <div
      className="milestone-field"
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        setOpen(false);
        commit(text);
      }}
    >
      <label className="search milestone-input">
        <Flag size={14} strokeWidth={1.7} aria-hidden="true" />
        <input
          value={text}
          aria-label={label}
          placeholder="None"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            else if (e.key === 'Escape') {
              setText(value);
              e.currentTarget.blur();
            }
          }}
        />
      </label>
      {open && !text && (
        <div className="milestone-picks" role="group" aria-label="Usual milestones">
          {MILESTONES.map((m) => (
            <button
              key={m}
              className="chip"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                commit(m);
                (document.activeElement as HTMLElement | null)?.blur();
              }}
            >
              {m}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- Who Wrote What

/** Clauses shown before "Show all". */
const FIRST_CLAUSES = 12;

export function WhoWroteWhat({
  project,
  docs,
  redlines,
  onRestore,
}: Omit<HistoryProps, 'onOpen'> & {
  /** Opens the editor on the latest draft with one paragraph's wording put back as an earlier draft had it. */
  onRestore: (paragraph: number, text: string) => void;
}) {
  const name = useNames(project);
  const all = useMemo(() => provenance(docs, redlines), [docs, redlines]);
  const [changedOnly, setChangedOnly] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  if (redlines.length === 0) return null;

  // The clauses: paragraphs with a number and heading, or, where a draft has none, every paragraph.
  const headed = all.filter((p) => p.clause);
  const rows = (headed.length > 0 ? headed : all).filter((p) => !changedOnly || p.since > 0);
  const shown = showAll ? rows : rows.slice(0, FIRST_CLAUSES);
  // How much of the latest draft's wording is each side's, by clause.
  const base = headed.length > 0 ? headed : all;
  const tally = { first: 0, ours: 0, theirs: 0, unset: 0 };
  for (const p of base) {
    if (p.since === 0) tally.first++;
    else {
      const side = project.drafts[p.since]?.side;
      tally[side ?? 'unset']++;
    }
  }
  const parts = [
    { key: 'first', label: `As in ${name(project.drafts[0])}`, n: tally.first },
    { key: 'ours', label: 'Our wording', n: tally.ours },
    { key: 'theirs', label: 'Their wording', n: tally.theirs },
    { key: 'unset', label: 'Changed by a draft not marked Us or Them', n: tally.unset },
  ].filter((x) => x.n > 0);

  return (
    <section className="card details-card">
      <div className="card-head">
        <div>
          <h2>Who Wrote What</h2>
          <div className="card-sub">Each clause of {name(project.drafts.at(-1))}, with the draft its wording is from. Open one to see it in every draft.</div>
        </div>
        <Segmented
          label="Which clauses"
          options={[
            { id: 'all', label: 'All' },
            { id: 'changed', label: 'Changed' },
          ]}
          value={changedOnly ? 'changed' : 'all'}
          onChange={(id) => setChangedOnly(id === 'changed')}
        />
      </div>
      <div className="details-split">
        <div className="details-split-bar" aria-hidden="true">
          {parts.map((x) => (
            <span key={x.key} className={`blame-${x.key}`} style={{ flexGrow: x.n }} />
          ))}
        </div>
        <ul className="details-split-key">
          {parts.map((x) => (
            <li key={x.key} className={`blame-${x.key}`}>
              {formatCount(x.n)} {x.label.charAt(0).toLowerCase() + x.label.slice(1)}
            </li>
          ))}
        </ul>
      </div>
      <ul className="blame-list">
        {shown.map((p) => {
          const since = project.drafts[p.since];
          const isOpen = open === p.paragraph;
          return (
            <li key={p.paragraph} className={isOpen ? 'open' : undefined}>
              <button className="blame-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.paragraph)}>
                <span className={`blame-mark ${p.since === 0 ? 'first' : (since?.side ?? 'unset')}`} aria-hidden="true" />
                <span className="details-clause">{p.clause ?? p.text}</span>
                <span className="blame-since">
                  {p.since === 0 ? (
                    <>Unchanged since {name(project.drafts[0])}</>
                  ) : (
                    <>
                      {p.origin === p.since ? 'Put in by ' : 'Wording from '}
                      <DraftRef draft={since} name={name(since)} />
                    </>
                  )}
                </span>
                <span className="blame-edits">{p.edits > 0 ? plural(p.edits, 'round') : ''}</span>
                <ChevronDown className="blame-chevron" size={15} strokeWidth={1.7} aria-hidden="true" />
              </button>
              {isOpen && <ClauseHistory project={project} docs={docs} redlines={redlines} paragraph={p.paragraph} onRestore={onRestore} />}
            </li>
          );
        })}
      </ul>
      {rows.length > FIRST_CLAUSES && (
        <div className="table-caption">
          <button className="text-btn" onClick={() => setShowAll((s) => !s)}>
            {showAll ? 'Show fewer' : `Show all ${formatCount(rows.length)} clauses`}
          </button>
        </div>
      )}
      {rows.length === 0 && <p className="details-empty">No clause has changed since {name(project.drafts[0])}.</p>}
    </section>
  );
}

const CHANGE_LABEL: Record<Version['change'], string> = {
  first: 'First draft',
  added: 'Put in',
  edited: 'Edited',
  moved: 'Moved',
  same: 'Unchanged',
};

/** Opens a draft at one of its paragraphs: its index, its text, and its change since the draft before, if it has one. */
export type OpenDraftAt = (draft: ProjectDraft, at: { index: number; text: string; block?: number }) => void;

/** One clause in every draft it is in, oldest first: each change marked against the draft before. Runs of drafts that
 * left it alone are one line. Any wording other than the latest's can be put back. With `onOpenAt`, each opens its draft
 * there, and on the Record brings its page out of the pile while pointed at (`data-draft-ref`, workspace/reach.ts). */
export function ClauseHistory({
  project,
  docs,
  redlines,
  paragraph,
  onOpenAt,
  onRestore,
}: Omit<HistoryProps, 'onOpen'> & { paragraph: number; onOpenAt?: OpenDraftAt; onRestore: (paragraph: number, text: string) => void }) {
  const name = useNames(project);
  const versions = useMemo(() => paragraphHistory(docs, redlines, paragraph), [docs, redlines, paragraph]);
  const now = versions.at(-1)?.text ?? '';
  // Unchanged drafts after a change fold into one line.
  const groups: { v: Version; prev: Version | undefined; same: Version[] }[] = [];
  versions.forEach((v, i) => {
    const last = groups.at(-1);
    if (v.change === 'same' && last) last.same.push(v);
    else groups.push({ v, prev: versions[i - 1], same: [] });
  });
  return (
    <ol className="clause-history" aria-label="This clause in every draft">
      {groups.map(({ v, prev, same }) => {
        const d = project.drafts[v.draft];
        const read = onOpenAt && d && (() => onOpenAt(d, { index: v.paragraph, text: v.text, block: v.block }));
        // All of it opens the draft, for the pointer; its name is the button. Words being selected don't.
        const press = (e: MouseEvent) => {
          if (!(e.target as Element).closest('button') && !window.getSelection()?.toString()) read?.();
        };
        const latest = v.draft === docs.length - 1 || same.some((s) => s.draft === docs.length - 1);
        return (
          <li key={v.draft} className={`clause-version ${v.change}${read ? ' opens' : ''}`} data-draft-ref={read && d.id} onClick={press} style={{ '--n': v.draft } as CSSProperties}>
            <div className="clause-version-head">
              <span className="clause-version-dot" aria-hidden="true" />
              <DraftRef draft={d} name={name(d)} onOpenAt={read} />
              <span className="history-meta">
                {d && formatDay(d.date.iso)} · {CHANGE_LABEL[v.change]}
                {same.length > 0 && `, then unchanged in ${same.map((s) => name(project.drafts[s.draft])).join(', ')}`}
              </span>
              {d?.milestone && <span className="mini-tag">{d.milestone}</span>}
              <span className="clause-version-actions">
                {latest ? (
                  <span className="mini-tag">Now</span>
                ) : (
                  v.text !== now && (
                    <button className="btn small" onClick={() => onRestore(paragraph, v.text)} title="Opens the editor on the latest draft with this wording put back">
                      <RotateCcw size={13} strokeWidth={1.7} aria-hidden="true" />
                      Put back this wording
                    </button>
                  )
                )}
              </span>
            </div>
            <p className="clause-version-text">
              {v.change === 'edited' && prev
                ? diffWords(prev.text, v.text).map((s, i) =>
                    s.kind === 'equal' ? <span key={i}>{s.text}</span> : s.kind === 'insert' ? <ins key={i}>{s.text}</ins> : <del key={i}>{s.text}</del>,
                  )
                : v.text}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
