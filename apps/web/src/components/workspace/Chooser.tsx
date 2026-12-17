// The chooser, in front of the Desk (a trial: App.tsx SHOW_CHOOSER). A draft that arrives, or is picked on the Table,
// opens here rather than straight into Compare: the draft's first page on the right, and on the left what it is, what
// changed since the draft before, and the four ways in (Read, Triage, Compare, Write), one of them suggested from how
// far its reading has got. The same four are the lens switch in the bar, which picks one too; once on the Desk, the
// lens switch is how to change.
import { BookOpen, GalleryVerticalEnd, GitCompareArrows, PenLine } from 'lucide-react';
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { changeCount, formatDay, formatSaved, type DraftInProgress, type ProjectDraft, type Run } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import type { Lens } from '../SidePanel.tsx';
import { formatCount, plural } from '../ui.tsx';
import type { Round } from './rounds.ts';
import { useFlown } from './zoom.ts';

/** The way in suggested for a draft: from whether it has changes, and how far they have been sorted and read. */
export function suggestLens(round: Round | null, run: Run | null): Lens {
  if (!round) return 'read';
  const total = changeCount(round.redline);
  if (total === 0) return 'read';
  const sorted = run?.triage?.length ?? 0;
  const read = run?.seen.length ?? 0;
  if (sorted === 0 && read === 0 && total >= 6) return 'triage';
  if (read < total) return 'compare';
  return 'write';
}

export function Chooser({
  draft,
  number,
  total,
  round,
  run,
  previousName,
  writing,
  onChoose,
  onBack,
}: {
  draft: ProjectDraft;
  /** Which draft this is in its project, and of how many. */
  number: number;
  total: number;
  /** This draft against the one before it; none for the first. */
  round: Round | null;
  /** The comparison of that round, once opened: how far it was sorted and read. */
  run: Run | null;
  previousName: string | null;
  /** The next draft, already being written from this one. */
  writing: DraftInProgress | null;
  onChoose: (lens: Lens) => void;
  onBack: () => void;
}) {
  const flown = useFlown();
  const suggested = suggestLens(round, run);
  const changes = round ? changeCount(round.redline) : 0;
  const sorted = run?.triage?.length ?? 0;
  const read = Math.min(changes, run?.seen.length ?? 0);
  const stats = round?.redline.stats;

  const options: { id: Lens; label: string; icon: ReactNode; key: string; text: string; state?: string; off?: string }[] = [
    {
      id: 'read',
      label: 'Read',
      icon: <BookOpen size={20} strokeWidth={1.5} />,
      key: 'R',
      text: 'The clean draft, with its date, who sent it and its clauses as an outline.',
    },
    {
      id: 'triage',
      label: 'Triage',
      icon: <GalleryVerticalEnd size={20} strokeWidth={1.5} />,
      key: 'T',
      text: changes
        ? `Sort the ${plural(changes, 'change')} card by card: pass what’s fine, flag what needs a proper read. A few minutes, anywhere.`
        : 'Sort the changes card by card: pass what’s fine, flag what needs a proper read.',
      state: sorted ? `${formatCount(Math.min(sorted, changes))} of ${formatCount(changes)} sorted` : undefined,
      off: round ? (changes ? undefined : 'Nothing changed since the draft before') : 'The first draft has nothing before it to sort',
    },
    {
      id: 'compare',
      label: 'Compare',
      icon: <GitCompareArrows size={20} strokeWidth={1.5} />,
      key: 'C',
      text: 'Every change marked up on the page, beside the list, read one at a time.',
      state: read ? `${formatCount(read)} of ${formatCount(changes)} read` : undefined,
      off: round ? undefined : 'The first draft has nothing before it to compare with',
    },
    {
      id: 'write',
      label: 'Write',
      icon: <PenLine size={20} strokeWidth={1.5} />,
      key: 'W',
      text: writing ? `Carry on with ${writing.name}, saved ${formatSaved(writing.savedAt)}.` : 'Start the next draft by changing this one.',
    },
  ];

  // The suggested way in takes the focus, so Enter opens it.
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) onBack();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <main className={flown ? 'ws-choose flown' : 'ws-choose'}>
      <section className="choose-main" aria-labelledby="choose-title">
        <p className="choose-eyebrow">
          Draft {formatCount(number)} of {formatCount(total)} · {formatDay(draft.date.iso)}
        </p>
        <h1 className="choose-title" id="choose-title">
          {draft.name}
        </h1>
        <p className="choose-since">
          {round && stats ? (
            changes === 0 ? (
              <>Reads the same as {previousName}.</>
            ) : (
              <>
                Since {previousName}: <span className="added">+{formatCount(stats.wordsInserted)}</span> <span className="removed">−{formatCount(stats.wordsDeleted)}</span> ·{' '}
                {plural(changes, 'change')}
              </>
            )
          ) : (
            <>The first draft of this project.</>
          )}
        </p>

        <h2 className="side-label choose-label">Open With</h2>
        <ul className="choose-list">
          {options.map((o, i) => (
            <li key={o.id} style={{ '--i': i } as CSSProperties}>
              <button
                ref={o.id === suggested ? first : undefined}
                className={o.id === suggested ? 'choose-option suggested' : 'choose-option'}
                disabled={!!o.off}
                title={o.off}
                onClick={() => onChoose(o.id)}
              >
                <span className="choose-icon" aria-hidden="true">
                  {o.icon}
                </span>
                <span className="choose-text">
                  <span className="choose-name">
                    {o.label}
                    {o.id === suggested && <span className="mini-tag">Suggested</span>}
                    {o.state && <span className="choose-state">{o.state}</span>}
                  </span>
                  <span className="choose-desc">{o.off ?? o.text}</span>
                </span>
                <kbd aria-hidden="true">{o.key}</kbd>
              </button>
            </li>
          ))}
        </ul>
        <p className="choose-hint dim">
          <kbd>Enter</kbd> opens the suggested one · <kbd>Esc</kbd> goes back · the bar’s switch changes it later
        </p>
      </section>

      <aside className="choose-preview" aria-label={`First page of ${draft.name}`}>
        <span className="choose-page vt" style={{ aspectRatio: String(draft.layout.page.widthPt / draft.layout.page.heightPt), '--vt': `d-${draft.id}` } as CSSProperties}>
          <PageSheet draft={draft} />
        </span>
      </aside>
    </main>
  );
}
