// The Read lens: one draft, clean, on the same page in the same place as the Compare and Write lenses show it. Beside
// it, what is known about the draft (its date, who sent it, the point the deal reached with it, all set here), what
// it changed since the draft before (which opens Compare), and its clauses as an outline to jump by. The primary
// button is the next step: writing the next draft from this one.
import { clauseOf } from '@redline/diff-core';
import { ArrowRight, Check, ListOrdered, PenLine } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MILESTONES, changeCount, type DraftSide, type ProjectDraft } from '../../model.ts';
import { BarMenu } from '../BarMenu.tsx';
import type { EditComments } from '../Comments.tsx';
import { DownloadDraft } from '../ExportMenu.tsx';
import { DocPane, blockTops, markFound, openAtFound, type DocItem } from '../Pages.tsx';
import { Styled } from '../RedlineView.tsx';
import { PanelHead, READING_LINE, atTop, findAnchor, useLeave, type Anchor, type LensRef } from '../SidePanel.tsx';
import { DateField } from '../TimelinePage.tsx';
import { Segmented, formatCount, plural } from '../ui.tsx';
import type { Round } from './rounds.ts';
import { useFlown } from './zoom.ts';
import { showPageOnPhone, usePhone } from '../../breakpoints.ts';

const SIDES: { id: DraftSide | 'none'; label: string }[] = [
  { id: 'none', label: 'Not set' },
  { id: 'ours', label: 'Us' },
  { id: 'theirs', label: 'Them' },
];

export function ReadView({
  draft,
  number,
  total,
  round,
  previousName,
  lens,
  handoff = null,
  writing = false,
  onCompare,
  onWrite,
  onSetDate,
  onSetDraft,
  onComments,
}: {
  draft: ProjectDraft;
  /** Which draft this is in its project, and of how many. */
  number: number;
  total: number;
  /** This draft against the one before it; none for the first. */
  round: Round | null;
  previousName: string | null;
  lens: LensRef;
  /** Come from another lens or another draft: open at the same paragraph, with no entrance but the panel's. */
  handoff?: Anchor | null;
  /** The next draft is already being written from this one. */
  writing?: boolean;
  onCompare: () => void;
  onWrite: () => void;
  onSetDate: (iso: string) => void;
  onSetDraft: (info: { side?: DraftSide | null; milestone?: string }) => void;
  onComments: EditComments;
}) {
  const paragraphs = draft.doc.paragraphs;
  const items = useMemo<DocItem[]>(
    () => paragraphs.map((p, i) => ({ block: i, number: i + 1, changed: false, align: p.align, content: <Styled part={p} /> })),
    [paragraphs],
  );
  const outline = useMemo(() => paragraphs.flatMap((p, index) => (clauseOf(p.text) ? [{ index, label: clauseOf(p.text)! }] : [])), [paragraphs]);
  const words = useMemo(() => paragraphs.reduce((n, p) => n + (p.text.trim() ? p.text.trim().split(/\s+/).length : 0), 0), [paragraphs]);

  const desk = useRef<HTMLDivElement | null>(null);
  const [paged, setPaged] = useState(0);
  const [quiet] = useState(() => handoff !== null);
  const start = useRef(handoff);
  // Come from another lens: the paragraph that was at the reading line goes to the same place here, before paint.
  useLayoutEffect(() => {
    const d = desk.current;
    const at = start.current;
    if (!d || !at || paged === 0) return;
    const block = findAnchor(paragraphs.map((p) => p.text), at);
    const y = blockTops(d).get(block);
    if (y !== undefined) d.scrollTo({ top: at.top ? 0 : y - at.offset, behavior: 'instant' });
    if (at.found) openAtFound(d, block);
    start.current = null;
  }, [paged]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The paragraph at the reading line, for the lens or draft switched to. */
  function readAnchor(): Anchor | null {
    const d = desk.current;
    if (!d) return null;
    const tops = blockTops(d);
    const line = d.scrollTop + d.clientHeight * READING_LINE;
    let at: Anchor | null = null;
    for (const [index, p] of paragraphs.entries()) {
      const top = tops.get(index);
      if (top === undefined) continue;
      if (!at || top <= line) at = { index, text: p.text, offset: top - d.scrollTop, top: atTop(d) };
      if (top > line) break;
    }
    return at;
  }
  const [leaving, leave] = useLeave();
  useEffect(() => {
    lens.current = { anchor: readAnchor, leave: (then) => { const at = readAnchor(); leave(() => then(at)); } };
    return () => {
      lens.current = null;
    };
  });

  const [current, setCurrent] = useState<number | null>(null);
  function goTo(index: number) {
    const d = desk.current;
    const y = d && blockTops(d).get(index);
    if (!d || y == null) return;
    setCurrent(index);
    showPageOnPhone(d.closest('.review-docs'));
    d.scrollTo({ top: y - d.clientHeight * READING_LINE, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    markFound(d, index, true);
  }

  const flown = useFlown();
  const phone = usePhone();
  const [milestone, setMilestone] = useState(draft.milestone ?? '');
  useEffect(() => setMilestone(draft.milestone ?? ''), [draft.milestone]);
  const stats = round?.redline.stats;

  return (
    <div className={['review read', flown && 'flown', quiet && 'quiet', leaving && 'leaving'].filter(Boolean).join(' ')}>
      <div className="review-body">
        <aside className="changes-panel side-panel read-panel" aria-label="About this draft">
          <PanelHead title={<h1 className="side-title">{draft.name}</h1>} sub={<>Draft {formatCount(number)} of {formatCount(total)}</>} actions={<DownloadDraft draft={draft} />} mode="review" />

          <h2 className="side-label side-label-list">This Draft</h2>
          <div className="editor-summary read-facts">
            <dl className="editor-rows">
              <div className="editor-row">
                <dt>Dated</dt>
                <dd className="read-date">
                  <DateField date={draft.date} onChange={onSetDate} />
                </dd>
              </div>
              <div className="editor-row">
                <dt>Sent by</dt>
                <dd>
                  <Segmented label="Who sent this draft" options={SIDES} value={draft.side ?? 'none'} onChange={(id) => onSetDraft({ side: id === 'none' ? null : id })} />
                </dd>
              </div>
              <div className="editor-row">
                <dt>Milestone</dt>
                <dd>
                  <input
                    className="read-milestone"
                    value={milestone}
                    list="read-milestones"
                    placeholder="None"
                    aria-label="Milestone reached with this draft"
                    onChange={(e) => setMilestone(e.target.value)}
                    onBlur={() => milestone.trim() !== (draft.milestone ?? '') && onSetDraft({ milestone: milestone.trim() })}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                  <datalist id="read-milestones">
                    {MILESTONES.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </dd>
              </div>
              <div className="editor-row">
                <dt>Length</dt>
                <dd>
                  {plural(words, 'word')} · {plural(paragraphs.length, 'paragraph')}
                </dd>
              </div>
            </dl>
          </div>

          {round && stats && (
            <>
              <h2 className="side-label side-label-list">
                Since <span className="side-count">{previousName}</span>
              </h2>
              <div className="editor-summary">
                <button className="editor-diff read-since" onClick={onCompare}>
                  {changeCount(round.redline) === 0 ? (
                    <span className="same">Reads the same</span>
                  ) : (
                    <>
                      <span className="added">+{formatCount(stats.wordsInserted)}</span>
                      <span className="removed">−{formatCount(stats.wordsDeleted)}</span>
                      <span className="editor-diff-count">{plural(changeCount(round.redline), 'change')}</span>
                      <ArrowRight size={15} strokeWidth={1.7} aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            </>
          )}

          {/* On a phone the clauses are a menu from the bottom bar instead (ClauseMenu), not a list to scroll past. */}
          {outline.length > 0 && !phone && (
            <>
              <h2 className="side-label side-label-list">
                Clauses <span className="side-count">{formatCount(outline.length)}</span>
              </h2>
              <ol className="changes-list side-list read-outline">
                {outline.map((c) => (
                  <li key={c.index}>
                    <button className={c.index === current ? 'read-clause on' : 'read-clause'} onClick={() => goTo(c.index)}>
                      {c.label}
                    </button>
                  </li>
                ))}
              </ol>
            </>
          )}

          <div className="changes-foot side-foot">
            <div className="changes-nav">
              {phone && outline.length > 0 ? <ClauseMenu outline={outline} current={current} onGo={goTo} /> : <span className="changes-pos" />}
              <button className="btn primary" onClick={onWrite}>
                <PenLine size={15} strokeWidth={1.7} aria-hidden="true" />
                {writing ? 'Continue the Next Draft' : 'Write the Next Draft'}
              </button>
            </div>
          </div>
        </aside>

        <section className="review-docs" aria-label={draft.name}>
          <div className="viewer single">
            <DocPane name={draft.name} role="Draft" layout={draft.layout} items={items} scrollRef={(el) => (desk.current = el)} onPaged={() => setPaged((n) => n + 1)} gutter={56} aside comments={{ paragraphs, onEdit: onComments }} />
          </div>
        </section>
      </div>
    </div>
  );
}

/** A phone's way to the clauses (owner, 2026-12-22): the outline as a menu from the bottom bar (BarMenu). */
function ClauseMenu({ outline, current, onGo }: { outline: { index: number; label: string }[]; current: number | null; onGo: (index: number) => void }) {
  return (
    <BarMenu icon={<ListOrdered size={16} strokeWidth={1.7} aria-hidden="true" />} label="Clauses" count={outline.length} className="read-clause-menu">
      {(close) =>
        outline.map((c) => (
          <button
            key={c.index}
            type="button"
            className={c.index === current ? 'select-option on' : 'select-option'}
            onClick={() => {
              onGo(c.index);
              close();
            }}
          >
            <span className="select-option-text">{c.label}</span>
            {c.index === current && <Check className="select-option-check" size={14} strokeWidth={2} aria-hidden="true" />}
          </button>
        ))
      }
    </BarMenu>
  );
}
