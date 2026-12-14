// A project's Review tab. Stack: the list of changes on the left, one at a time, and on the right the revised draft, marked up,
// lying on top of the original (its corner showing). The primary button is always the next step: "Next change"
// while there are changes left, then "Add next draft". Clicking the corner of the page beneath lays the two
// drafts side by side and closes the list; "Changes" (or Escape) brings it back. The top page is left to reading
// and selecting text. J and K step through from anywhere.
import { summarizeChanges, type Block, type ChangeSummary } from '@redline/diff-core';
import { Check, ChevronUp, FilePlus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react';
import type { DocView, Run } from '../model.ts';
import { Notice, formatCount, plural } from './ui.tsx';
import { PageSheet } from './DraftPage.tsx';
import { SideBySideView, StackView, type Focus } from './Viewers.tsx';
import { RevealContext, revealDelay, type Reveal } from './RedlineView.tsx';

/** The changes' entrance: after the pages are in, one change every STEP ms (closer together for many, so all are in
 * within SPAN), each drawn in on the page as its row appears in the list. */
const REVEAL_START = 500;
const REVEAL_START_FLOWN = 800;
const REVEAL_STEP = 60;
const REVEAL_SPAN = 3000;

type Kind = ChangeSummary['kind'];
const KIND_LABEL: Record<Kind, string> = {
  modify: 'Edited',
  insert: 'Added',
  delete: 'Removed',
};
const KIND_COLOR: Record<Kind, string> = {
  modify: 'var(--t-blue-dot)',
  insert: 'var(--t-green-dot)',
  delete: 'var(--t-red-dot)',
};
const KINDS: Kind[] = ['modify', 'insert', 'delete'];

export function ReviewPage({
  run,
  docView,
  onDocView,
  onSelect,
  onCompareNext,
  arriving = false,
}: {
  run: Run;
  docView: DocView;
  /** Changes the view; going side by side, the app flies the stack's pages apart (pageFlight.ts). */
  onDocView: (v: DocView) => void;
  /** Opens a change: it becomes the current one and counts as reviewed. */
  onSelect: (block: number) => void;
  /** Starts a new comparison with this revised draft as the original. */
  onCompareNext: () => void;
  /** The draft pages are still flying in: hold the drafts at their first page until they land. */
  arriving?: boolean;
}) {
  const { redline, original, revised } = run;
  const summaries = useMemo(() => summarizeChanges(redline), [redline]);
  const seen = useMemo(() => new Set(run.seen), [run.seen]);
  const [shown, setShown] = useState<Record<Kind, boolean>>({
    modify: true,
    insert: true,
    delete: true,
  });
  const visible = summaries.filter((s) => shown[s.kind]);
  // Opened by the pages flying in: the screen and its pages skip their own entrance, now and when the flight ends.
  const [flown] = useState(arriving);
  const [t0] = useState(() => performance.now());
  // Kept across recomputes of the reveal, so marks already drawn don't play again.
  const [started] = useState(() => new WeakMap<Block, Map<string, number>>());
  const [last] = useState(() => ({ at: 0 }));
  const reveal = useMemo<Reveal>(() => {
    const start = flown ? REVEAL_START_FLOWN : REVEAL_START;
    const step = Math.min(REVEAL_STEP, REVEAL_SPAN / Math.max(1, summaries.length));
    const delays = new Map(summaries.map((s, i) => [redline.blocks[s.block]!, start + i * step] as const));
    return { t0, delays, started, last };
  }, [t0, flown, summaries, redline, started, last]);
  const [focus, setFocus] = useState<Focus | null>(run.at === null ? null : { block: run.at, nonce: 0 });

  const counts = useMemo(() => {
    const c: Record<Kind, number> = { modify: 0, insert: 0, delete: 0 };
    for (const s of summaries) c[s.kind]++;
    return c;
  }, [summaries]);
  const reviewed = summaries.filter((s) => seen.has(s.block)).length;
  const allReviewed = summaries.length > 0 && reviewed === summaries.length;

  function open(block: number, scroll = true) {
    onSelect(block);
    if (scroll) setFocus((f) => ({ block, nonce: (f?.nonce ?? 0) + 1 }));
  }

  // A fresh comparison opens on its first change, so the reviewer starts reading at once.
  const first = summaries[0];
  const held = useRef(false);
  useEffect(() => {
    if (run.at === null && first) {
      held.current = arriving;
      open(first.block, !arriving);
    }
  }, [run.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Once the pages have landed, glide to the first change.
  useEffect(() => {
    if (arriving || !held.current || run.at === null) return;
    held.current = false;
    const block = run.at;
    setFocus((f) => ({ block, nonce: (f?.nonce ?? 0) + 1 }));
  }, [arriving]); // eslint-disable-line react-hooks/exhaustive-deps

  const index = visible.findIndex((s) => s.block === run.at);
  const firstUnseen = visible.find((s) => !seen.has(s.block));
  // After the last change in the list, "next" goes back to the first one not yet seen.
  const nextChange = index >= 0 && index < visible.length - 1 ? visible[index + 1] : index < 0 ? visible[0] : firstUnseen;
  const prevChange = index > 0 ? visible[index - 1] : undefined;

  const view = useRef(docView);
  view.current = docView;
  const onDocViewRef = useRef(onDocView);
  onDocViewRef.current = onDocView;


  // Only the page beneath (its corner, past the top page's edge) spreads the stack. The top page is left to reading:
  // a click or drag on its text selects it, as reviewers do to copy and quote clauses.
  function onStackClick(e: ReactMouseEvent) {
    const t = e.target instanceof Element ? e.target : null;
    if (t?.closest('.stack-under')) onDocView('side');
  }

  const go = useRef({ next: () => {}, prev: () => {} });
  go.current = {
    next: () => nextChange && open(nextChange.block),
    prev: () => prevChange && open(prevChange.block),
  };
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.closest('input, textarea, select') || t.isContentEditable)) return;
      if (e.key === 'j' || e.key === 'J') go.current.next();
      else if (e.key === 'k' || e.key === 'K') go.current.prev();
      else if (e.key === 'Escape' && view.current === 'side') onDocViewRef.current('stack');
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Keep the current change in sight in the list.
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [run.at]);

  const position = index >= 0 ? `${formatCount(index + 1)} of ${formatCount(visible.length)}` : plural(visible.length, 'change');

  return (
    <div className={flown ? 'review flown' : 'review'}>
      <div className={docView === 'side' ? 'review-body spread' : 'review-body'}>
        {docView === 'stack' && (
          <aside className="changes-panel" aria-label="Changes">
            <div className="changes-head">
              <h1 className="review-doc-title">{revised.name}</h1>
              {summaries.length > 0 && (
                <div className="kind-filter">
                  <span className="kind-filter-label" id="kind-filter-label">
                    Show
                  </span>
                  <div className="chips" role="group" aria-labelledby="kind-filter-label">
                    {KINDS.filter((k) => counts[k] > 0).map((k) => (
                      <button
                        key={k}
                        className={shown[k] ? 'chip on' : 'chip'}
                        aria-pressed={shown[k]}
                        style={{ '--c': KIND_COLOR[k] } as CSSProperties}
                        onClick={() => setShown({ ...shown, [k]: !shown[k] })}
                      >
                        <span className="swatch" aria-hidden="true" />
                        {KIND_LABEL[k]} <span className="kind-count">{formatCount(counts[k])}</span>
                      </button>
                    ))}
                  </div>
                  {visible.length < summaries.length && (
                    <div className="status-bar" aria-live="polite">
                      <span>
                        {formatCount(summaries.length - visible.length)} of {formatCount(summaries.length)} hidden
                      </span>
                      <button className="text-btn" onClick={() => setShown({ modify: true, insert: true, delete: true })}>
                        Show all
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {summaries.length === 0 ? (
              <div className="changes-empty">
                <Notice kind="ok" lead="No differences.">
                  The two drafts have the same text.
                </Notice>
              </div>
            ) : visible.length === 0 ? (
              <p className="changes-empty dim">No changes of the kinds selected.</p>
            ) : (
              <ol className="changes-list" ref={listRef}>
                {visible.map((s) => (
                  <li key={s.block} style={{ animationDelay: revealDelay(reveal, reveal.delays.get(redline.blocks[s.block]!) ?? 0) }}>
                    <ChangeRow s={s} current={s.block === run.at} seen={seen.has(s.block)} onOpen={() => open(s.block)} />
                  </li>
                ))}
              </ol>
            )}

            <div className="changes-foot">
              <div className="changes-nav">
                <span className="changes-pos">
                  {summaries.length > 0 && index >= 0 && <ProgressRing value={(index + 1) / visible.length} />}
                  {summaries.length > 0 && <span aria-label={index >= 0 ? `Change ${position}` : undefined}>{position}</span>}
                </span>
                {summaries.length > 0 && (
                  <button
                    className="icon-btn"
                    onClick={go.current.prev}
                    disabled={!prevChange}
                    aria-label="Previous change"
                    title="Previous change (K)"
                  >
                    <ChevronUp size={16} strokeWidth={1.7} aria-hidden="true" />
                  </button>
                )}
                {summaries.length === 0 || (allReviewed && index === visible.length - 1) ? (
                  <button className="btn primary" onClick={onCompareNext}>
                    <FilePlus size={15} strokeWidth={1.7} aria-hidden="true" />
                    Add next draft
                  </button>
                ) : (
                  <button className="btn primary" onClick={go.current.next} disabled={!nextChange}>
                    {index === visible.length - 1 ? 'Next unreviewed' : 'Next change'}
                    <kbd aria-hidden="true">J</kbd>
                  </button>
                )}
              </div>
            </div>
          </aside>
        )}

        <RevealContext.Provider value={reveal}>
        <section className="review-docs" aria-label="Drafts" onClick={docView === 'stack' ? onStackClick : undefined}>
          {docView === 'side' ? (
            <SideBySideView
              blocks={redline.blocks}
              original={original}
              revised={revised}
              focus={focus}
              current={run.at}
              onPick={(b) => open(b, false)}
            />
          ) : (
            <StackView
              blocks={redline.blocks}
              revised={revised}
              under={<PageSheet draft={original} />}
              focus={focus}
              current={run.at}
              onPick={(b) => open(b, false)}
            />
          )}
        </section>
        </RevealContext.Provider>
      </div>
    </div>
  );
}

/** One change: where it is, what changed in a line, and a tick once it has been opened. */
function ChangeRow({ s, current, seen, onOpen }: { s: ChangeSummary; current: boolean; seen: boolean; onOpen: () => void }) {
  return (
    <button className={current ? 'change-row current' : 'change-row'} aria-current={current || undefined} onClick={onOpen}>
      <span className="change-kind" style={{ '--c': KIND_COLOR[s.kind] } as CSSProperties} aria-hidden="true" />
      <span className="change-main">
        <span className="change-where">
          <span className="change-where-text">{s.clause ?? `Paragraph ${s.paragraph}`}</span>
          {s.kind !== 'modify' && <span className="mini-tag">{KIND_LABEL[s.kind]}</span>}
        </span>
        <span className="change-line">
          {s.removed && <del>{s.removed}</del>}
          {s.removed && s.added && <span className="change-arrow"> → </span>}
          {s.added && <ins>{s.added}</ins>}
        </span>
      </span>
      <span className="change-seen" title={seen ? 'Reviewed' : 'Not reviewed yet'}>
        {seen ? <Check size={15} strokeWidth={2} aria-label="Reviewed" /> : <span className="sr-only">Not reviewed yet</span>}
      </span>
    </button>
  );
}

/** How far through the list: a small ring that fills clockwise from the top. */
function ProgressRing({ value }: { value: number }) {
  const r = 6.5;
  const c = 2 * Math.PI * r;
  return (
    <svg className="progress-ring" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle className="progress-ring-track" cx="8" cy="8" r={r} />
      <circle className="progress-ring-fill" cx="8" cy="8" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))} />
    </svg>
  );
}
