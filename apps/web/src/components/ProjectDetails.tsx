// Below the fold on a project's Home tab: where the project stands in more detail. The drafts on their timeline (as
// on History), the drafts in progress (written here, saved, not finished), what the latest draft changed clause by clause (with a bar of how the changes split), every round with bars sized to its changes, and the clauses that keep changing. Then the history read as Git reads a repository's
// (HistoryTools): points reopened, a search of every draft, who sent each draft, and who wrote each clause with its
// wording in every draft. Each part rises in a short stagger after the other when the fold is passed (ProjectHome).
import { compareDocuments, summarizeChanges, type ChangeSummary, type Redline } from '@redline/diff-core';
import { ArrowRight, Pencil } from 'lucide-react';
import { memo, useMemo } from 'react';
import { changeCount, dayNumber, formatDay, formatSaved, type DraftSide, type Project, type ProjectDraft, type Run } from '../model.ts';
import { DraftSides, ReopenedPoints, SearchDrafts, WhoWroteWhat } from './HistoryTools.tsx';
import { shortName, TimelinePage } from './TimelinePage.tsx';
import { formatCount, plural } from './ui.tsx';

/** Most changes listed for the latest draft; the rest are a click away in Review. */
const SHOWN = 6;

interface Round {
  a: ProjectDraft;
  b: ProjectDraft;
  redline: Redline;
  changes: ChangeSummary[];
}

/** Memoized: revealing the details (ProjectHome's state) mustn't rebuild them as the glide starts. */
export const ProjectDetails = memo(function ProjectDetails({
  project,
  runs,
  onReview,
  onOpenPair,
  onSetDate,
  onAddDraft,
  onContinue,
  onSetDraft,
  onRestore,
  revealed = true,
}: {
  project: Project;
  runs: Run[];
  onReview: () => void;
  /** A comparison of two drafts, at one of its changes if `block` is given. */
  onOpenPair: (original: ProjectDraft, revised: ProjectDraft, block?: number) => void;
  /** Sets who sent a draft, or its milestone. */
  onSetDraft: (draftId: number, info: { side?: DraftSide | null; milestone?: string }) => void;
  /** The editor on the latest draft, with one paragraph's wording put back as an earlier draft had it. */
  onRestore: (paragraph: number, text: string) => void;
  onSetDate: (draftId: number, iso: string) => void;
  onAddDraft: () => void;
  /** Back to writing a draft in progress, by the draft it was started from. */
  onContinue: (baseId: number) => void;
  /** Reached (ProjectHome): the timeline draws in each time it is. */
  revealed?: boolean;
}) {
  const { drafts } = project;
  // Each draft with the one before it: the comparison already run, or worked out here.
  const rounds = useMemo<Round[]>(
    () =>
      drafts.slice(1).map((b, i) => {
        const a = drafts[i]!;
        const redline = runs.find((r) => r.originalId === a.id && r.revisedId === b.id)?.redline ?? compareDocuments(a.doc, b.doc);
        return { a, b, redline, changes: summarizeChanges(redline) };
      }),
    [drafts, runs],
  );
  // The drafts in progress, newest saved first, each with what it changes in the draft it was started from.
  const working = useMemo(
    () =>
      (project.inProgress ?? [])
        .flatMap((w) => {
          const base = drafts.find((d) => d.id === w.baseId);
          return base ? [{ w, base, redline: compareDocuments(base.doc, { paragraphs: w.paragraphs }) }] : [];
        })
        .reverse(),
    [project.inProgress, drafts],
  );
  const docs = useMemo(() => drafts.map((d) => d.doc), [drafts]);
  const redlines = useMemo(() => rounds.map((r) => r.redline), [rounds]);
  const openRound = (round: number, block: number) => {
    const a = drafts[round];
    const b = drafts[round + 1];
    if (a && b) onOpenPair(a, b, block);
  };
  const name = (d: ProjectDraft) => shortName(d.name, project.name);
  const first = drafts[0];
  const latest = drafts.at(-1);
  const last = rounds.at(-1);
  if (!first || !latest) return null;

  const days = (a: ProjectDraft, b: ProjectDraft) => Math.round(dayNumber(b.date.iso) - dayNumber(a.date.iso));
  const clauses = recurringClauses(rounds);
  const words = (r: Round) => r.redline.stats.wordsInserted + r.redline.stats.wordsDeleted;
  const maxChanges = Math.max(1, ...rounds.map((r) => changeCount(r.redline)));
  const maxWords = Math.max(1, ...rounds.map(words));
  const split = last ? (['insert', 'modify', 'delete'] as const).map((kind) => ({ kind, n: last.changes.filter((c) => c.kind === kind).length })) : [];

  return (
    <>
      <header className="details-head">
        <h2>Where Things Stand</h2>
        <p>
          {name(latest)} is the latest draft, dated {formatDay(latest.date.iso)}
          {last ? `, ${plural(days(last.a, latest), 'day')} after ${name(last.a)}.` : '. Add the next draft to compare them.'}
        </p>
      </header>

      <div className="details-timeline">
        <TimelinePage project={project} runs={runs} onOpenPair={onOpenPair} onSetDate={onSetDate} onNewDraft={onAddDraft} onContinue={onContinue} play={revealed} compact />
      </div>

      {working.length > 0 && (
        <section className="card details-card">
          <div className="card-head">
            <div>
              <h2>Drafts in Progress</h2>
              <div className="card-sub">Written here and saved, not finished yet</div>
            </div>
          </div>
          <ul className="details-working">
            {working.map(({ w, base, redline }) => (
              <li key={w.baseId}>
                <button onClick={() => onContinue(w.baseId)}>
                  <span className="details-working-icon" aria-hidden="true">
                    <Pencil size={15} strokeWidth={1.7} />
                  </span>
                  <span className="details-working-text">
                    <span className="details-clause">{shortName(w.name, project.name)}</span>
                    <span className="details-working-sub">
                      From {name(base)} · saved {formatSaved(w.savedAt)}
                    </span>
                  </span>
                  <span className="details-working-diff">
                    {plural(changeCount(redline), 'change')}
                    <span className="added">+{formatCount(redline.stats.wordsInserted)}</span>
                    <span className="removed">−{formatCount(redline.stats.wordsDeleted)}</span>
                  </span>
                  <span className="btn small">
                    Continue
                    <ArrowRight size={14} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card details-card">
        <div className="card-head">
          <div>
            <h2>What Changed in {name(latest)}</h2>
            <div className="card-sub">{last ? `Since ${name(last.a)}, clause by clause` : 'Nothing to compare yet'}</div>
          </div>
          {last && last.changes.length > 0 && (
            <button className="btn small" onClick={onReview}>
              Review all {formatCount(last.changes.length)}
              <ArrowRight size={14} strokeWidth={1.7} aria-hidden="true" />
            </button>
          )}
        </div>
        {last && last.changes.length > 0 && (
          <div className="details-split">
            <div className="details-split-bar" aria-hidden="true">
              {split.map(({ kind, n }) => n > 0 && <span key={kind} className={kind} style={{ flexGrow: n }} />)}
            </div>
            <ul className="details-split-key">
              {split.map(({ kind, n }) => (
                <li key={kind} className={kind}>
                  {formatCount(n)} {KIND[kind].toLowerCase()}
                </li>
              ))}
            </ul>
          </div>
        )}
        {last && last.changes.length > 0 ? (
          <ol className="details-changes">
            {last.changes.slice(0, SHOWN).map((c) => (
              <li key={c.block}>
                <span className={`details-kind ${c.kind}`}>{KIND[c.kind]}</span>
                <span className="details-clause">{c.clause ?? `Paragraph ${c.paragraph}`}</span>
                <span className="details-words">
                  {c.removed && <del>{c.removed}</del>}
                  {c.removed && c.added && <span aria-hidden="true"> → </span>}
                  {c.added && <ins>{c.added}</ins>}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="details-empty">{last ? 'The two drafts read the same.' : 'Add a second draft to see what it changes.'}</p>
        )}
        {last && last.changes.length > SHOWN && <div className="table-caption">And {plural(last.changes.length - SHOWN, 'more change')} in Review.</div>}
      </section>

      {rounds.length > 0 && (
        <section className="card table-card details-card">
          <div className="card-head">
            <div>
              <h2>Every Round</h2>
              <div className="card-sub">Each draft against the one before it</div>
            </div>
          </div>
          <table className="table details-rounds">
            <thead>
              <tr>
                <th>Round</th>
                <th>Dated</th>
                <th className="num">Days</th>
                <th className="num">Changes</th>
                <th className="num">Words</th>
                <th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {[...rounds].reverse().map((r) => (
                <tr key={r.b.id} onClick={() => onOpenPair(r.a, r.b)}>
                  <td>
                    {name(r.a)} → <strong>{name(r.b)}</strong>
                  </td>
                  <td>{formatDay(r.b.date.iso)}</td>
                  <td className="num">{formatCount(days(r.a, r.b))}</td>
                  <td className="num">
                    <span className="details-bar-cell">
                      <span className="details-bar" aria-hidden="true">
                        <span style={{ width: `${(changeCount(r.redline) / maxChanges) * 100}%` }} />
                      </span>
                      {formatCount(changeCount(r.redline))}
                    </span>
                  </td>
                  <td className="num details-words-cell">
                    <span className="details-bar-cell">
                      <span className="details-bar words" aria-hidden="true">
                        <span style={{ width: `${(words(r) / maxWords) * 100}%` }}>
                          <i className="added" style={{ flexGrow: r.redline.stats.wordsInserted }} />
                          <i className="removed" style={{ flexGrow: r.redline.stats.wordsDeleted }} />
                        </span>
                      </span>
                      <span>
                        <span className="added">+{formatCount(r.redline.stats.wordsInserted)}</span>{' '}
                        <span className="removed">−{formatCount(r.redline.stats.wordsDeleted)}</span>
                      </span>
                    </span>
                  </td>
                  <td className="num">
                    <button className="icon-btn" aria-label={`Open ${name(r.a)} to ${name(r.b)}`}>
                      <ArrowRight size={14} strokeWidth={1.7} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {clauses.length > 0 && (
        <section className="card details-card">
          <div className="card-head">
            <div>
              <h2>Clauses That Keep Changing</h2>
              <div className="card-sub">Changed in more than one round: where the negotiation is</div>
            </div>
          </div>
          <ul className="details-clauses">
            {clauses.map(({ clause, count }) => (
              <li key={clause}>
                <span className="details-clause">{clause}</span>
                <span className="details-meter" aria-hidden="true">
                  <span style={{ width: `${(count / rounds.length) * 100}%` }} />
                </span>
                <span className="details-count">
                  {count} of {rounds.length} rounds
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ReopenedPoints project={project} docs={docs} redlines={redlines} onOpen={openRound} />
      <SearchDrafts project={project} docs={docs} redlines={redlines} onOpen={openRound} />
      <WhoWroteWhat project={project} docs={docs} redlines={redlines} onOpen={openRound} onRestore={onRestore} />
      <DraftSides project={project} onSetDraft={onSetDraft} />
    </>
  );
});

const KIND: Record<ChangeSummary['kind'], string> = { modify: 'Edited', insert: 'Added', delete: 'Removed' };

/** Numbered clauses changed in two or more rounds, most often first (at most five). */
function recurringClauses(rounds: Round[]): { clause: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const r of rounds) {
    for (const clause of new Set(r.changes.map((c) => c.clause).filter((c): c is string => !!c))) counts.set(clause, (counts.get(clause) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], undefined, { numeric: true }))
    .slice(0, 5)
    .map(([clause, count]) => ({ clause, count }));
}
