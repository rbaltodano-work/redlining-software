// Combine Markups (as `git merge`): two drafts each made from the same earlier draft (a colleague's markup and the
// client's, say) combined into one. Pick the draft both were made from and the two markups; each one's changes are
// kept, edits to different words of one clause are both kept, and where both changed the same words, or one took out
// a clause the other edited, the reader chooses. The result opens in the editor as the next draft.
import { diffWords, gatherComments, mergeDrafts, type Paragraph } from '@redline/diff-core';
import { ArrowLeft, Check, GitMerge, PenLine } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Project, ProjectDraft } from '../model.ts';
import { shortName } from './TimelinePage.tsx';
import { Notice, formatCount, plural } from './ui.tsx';

type Choice = 'ours' | 'theirs' | 'base' | 'none';

const FROM_LABEL = { ours: 'First markup', theirs: 'Second markup', both: 'Both markups', combined: 'Both, combined' } as const;

export function MergePage({
  project,
  onBack,
  onOpen,
}: {
  project: Project;
  onBack: () => void;
  /** The combined text, as the next draft in the editor, compared with `baseId` (the later markup). */
  onOpen: (baseId: number, paragraphs: Paragraph[]) => void;
}) {
  const { drafts } = project;
  const name = (d: ProjectDraft | undefined) => (d ? (d.label ?? shortName(d.name, project.name)) : '');
  // By default the last three drafts: the one before two markups of it.
  const [baseId, setBaseId] = useState(drafts.at(-3)?.id ?? drafts[0]?.id ?? 0);
  const [oursId, setOursId] = useState(drafts.at(-2)?.id ?? 0);
  const [theirsId, setTheirsId] = useState(drafts.at(-1)?.id ?? 0);
  const base = drafts.find((d) => d.id === baseId);
  const ours = drafts.find((d) => d.id === oursId);
  const theirs = drafts.find((d) => d.id === theirsId);
  const distinct = new Set([baseId, oursId, theirsId]).size === 3;

  const result = useMemo(() => (base && ours && theirs && distinct ? mergeDrafts(base.doc, ours.doc, theirs.doc) : null), [base, ours, theirs, distinct]);
  const [choices, setChoices] = useState<Map<number, Choice>>(new Map());
  const [whole, setWhole] = useState(false);
  // A new pick of drafts starts the choices over.
  const key = `${baseId}:${oursId}:${theirsId}`;
  const [lastKey, setLastKey] = useState(key);
  if (key !== lastKey) {
    setLastKey(key);
    setChoices(new Map());
  }

  const conflicts = result?.paragraphs.flatMap((p, i) => (p.conflict ? [i] : [])) ?? [];
  const left = conflicts.filter((i) => !choices.has(i)).length;
  const counts = { ours: 0, theirs: 0, both: 0, combined: 0 };
  for (const p of result?.paragraphs ?? []) if (p.from in counts) counts[p.from as keyof typeof counts]++;
  // The later of the two markups: the editor compares the combined draft with it.
  const later = [ours, theirs].filter((d): d is ProjectDraft => !!d).sort((a, b) => drafts.indexOf(b) - drafts.indexOf(a))[0];

  function open() {
    if (!result || !later || left > 0) return;
    const out: Paragraph[] = [];
    result.paragraphs.forEach((p, i) => {
      if (!p.conflict) {
        out.push({ text: p.text, ...(p.runs && { runs: p.runs }), ...(p.align && { align: p.align }) });
        return;
      }
      const c = choices.get(i);
      const chosen = c === 'ours' ? p.conflict.ours : c === 'theirs' ? p.conflict.theirs : c === 'base' ? p.conflict.base : null;
      if (chosen) out.push(chosen);
    });
    onOpen(later.id, gatherComments(out, [later, later === ours ? theirs : ours].flatMap((d) => (d ? [d.doc.paragraphs] : []))));
  }

  const picker = (label: string, value: number, set: (id: number) => void) => (
    <div className="merge-pick">
      <span className="merge-pick-label" id={`pick-${label}`}>
        {label}
      </span>
      <div className="chips" role="group" aria-labelledby={`pick-${label}`}>
        {drafts.map((d) => (
          <button key={d.id} className="chip" aria-pressed={d.id === value} onClick={() => set(d.id)}>
            {name(d)}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <main className="screen merge-page">
      <header className="page-head screen-head">
        <div className="page-head-text">
          <button className="text-btn merge-back" onClick={onBack}>
            <ArrowLeft size={14} strokeWidth={1.7} aria-hidden="true" />
            {project.name}
          </button>
          <h1 className="page-title">Combine Markups</h1>
          <p className="page-sub">
            Two drafts each made from the same earlier one, combined: each one’s changes are kept, and where both changed the same words, you choose.
          </p>
        </div>
      </header>

      <section className="card details-card merge-picks">
        {picker('Both made from', baseId, setBaseId)}
        {picker('First markup', oursId, setOursId)}
        {picker('Second markup', theirsId, setTheirsId)}
      </section>

      {!distinct ? (
        <Notice kind="warn" lead="Pick three different drafts.">
          The draft both markups were made from, and the two markups.
        </Notice>
      ) : result ? (
        <>
          <section className="card details-card">
            <div className="card-head">
              <div>
                <h2>
                  {name(ours)} and {name(theirs)}, Combined
                </h2>
                <div className="card-sub">
                  {[
                    counts.ours && `${plural(counts.ours, 'change')} from ${name(ours)}`,
                    counts.theirs && `${plural(counts.theirs, 'change')} from ${name(theirs)}`,
                    counts.both && `${formatCount(counts.both)} made by both`,
                    counts.combined && `${plural(counts.combined, 'clause')} with both edits`,
                    conflicts.length ? plural(conflicts.length, 'conflict') : 'no conflicts',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <button className="chip" aria-pressed={whole} onClick={() => setWhole((w) => !w)}>
                Show unchanged paragraphs
              </button>
            </div>
            <ol className="merge-list">
              {result.paragraphs.map((p, i) => {
                if (p.from === 'base' && !whole) return null;
                if (!p.conflict)
                  return (
                    <li key={i} className={`merge-para ${p.from}`}>
                      {p.from !== 'base' && <span className={`merge-from ${p.from}`}>{FROM_LABEL[p.from as keyof typeof FROM_LABEL]}</span>}
                      <p>{p.text}</p>
                    </li>
                  );
                const choice = choices.get(i);
                const c = p.conflict;
                const options: { id: Choice; label: string; para: Paragraph | null }[] = [
                  { id: 'ours', label: `Use ${name(ours)}`, para: c.ours },
                  { id: 'theirs', label: `Use ${name(theirs)}`, para: c.theirs },
                  { id: 'base', label: `Keep ${name(base)}`, para: c.base },
                ];
                return (
                  <li key={i} className={choice ? 'merge-conflict settled' : 'merge-conflict'}>
                    <div className="merge-conflict-head">
                      <span className="tag orange">{choice ? 'Settled' : 'Conflict'}</span>
                      <span className="history-meta">Both markups changed this, differently</span>
                    </div>
                    <div className="merge-sides">
                      {options.map((o) => (
                        <button key={o.id} className="merge-side" aria-pressed={choice === o.id} onClick={() => setChoices((m) => new Map(m).set(i, o.id))}>
                          <span className="merge-side-head">
                            {choice === o.id && <Check size={14} strokeWidth={2} aria-hidden="true" />}
                            {o.label}
                          </span>
                          <span className="merge-side-text">
                            {o.para === null ? (
                              <em className="dim">Taken out</em>
                            ) : o.id !== 'base' && c.base ? (
                              diffWords(c.base.text, o.para.text).map((s, k) =>
                                s.kind === 'equal' ? <span key={k}>{s.text}</span> : s.kind === 'insert' ? <ins key={k}>{s.text}</ins> : <del key={k}>{s.text}</del>,
                              )
                            ) : (
                              o.para.text
                            )}
                          </span>
                        </button>
                      ))}
                    </div>
                    <button className="text-btn" aria-pressed={choice === 'none'} onClick={() => setChoices((m) => new Map(m).set(i, 'none'))}>
                      {choice === 'none' ? 'Left out' : 'Leave it out'}
                    </button>
                  </li>
                );
              })}
            </ol>
            {!whole && result.paragraphs.every((p) => p.from === 'base') && <p className="details-empty">Neither markup changed {name(base)}.</p>}
          </section>
          <div className="merge-foot">
            <span className="dim">
              {left > 0
                ? `${plural(left, 'conflict')} left to settle`
                : `Opens in the editor as the next draft, compared with ${name(later)}${project.inProgress?.some((w) => w.baseId === later?.id) ? ': saving it replaces the draft in progress from it' : ''}.`}
            </span>
            <button className="btn primary" onClick={open} disabled={left > 0}>
              {left > 0 ? <GitMerge size={15} strokeWidth={1.7} aria-hidden="true" /> : <PenLine size={15} strokeWidth={1.7} aria-hidden="true" />}
              Open as New Draft
            </button>
          </div>
        </>
      ) : null}
    </main>
  );
}
