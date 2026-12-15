// The list of changes, shared by Review and the draft editor: which kinds to show (also the legend), and one row per
// changed paragraph (where, what changed in a line, a tick once reviewed).
import type { ChangeSummary } from '@redline/diff-core';
import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';
import { formatCount } from './ui.tsx';

export type Kind = ChangeSummary['kind'];
export const KIND_LABEL: Record<Kind, string> = {
  modify: 'Edited',
  insert: 'Added',
  delete: 'Removed',
};
export const KIND_COLOR: Record<Kind, string> = {
  modify: 'var(--mod-dot)',
  insert: 'var(--t-green-dot)',
  delete: 'var(--t-red-dot)',
};
export const KINDS: Kind[] = ['modify', 'insert', 'delete'];
export const ALL_KINDS: Record<Kind, boolean> = { modify: true, insert: true, delete: true };

export function countKinds(summaries: ChangeSummary[]): Record<Kind, number> {
  const c: Record<Kind, number> = { modify: 0, insert: 0, delete: 0 };
  for (const s of summaries) c[s.kind]++;
  return c;
}

/** "Show" and a chip per kind present, with its count; a line saying how many are hidden while any kind is off. */
export function KindFilter({
  summaries,
  shown,
  onShown,
}: {
  summaries: ChangeSummary[];
  shown: Record<Kind, boolean>;
  onShown: (shown: Record<Kind, boolean>) => void;
}) {
  const counts = countKinds(summaries);
  const visible = summaries.filter((s) => shown[s.kind]).length;
  return (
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
            onClick={() => onShown({ ...shown, [k]: !shown[k] })}
          >
            <span className="swatch" aria-hidden="true" />
            {KIND_LABEL[k]} <span className="kind-count">{formatCount(counts[k])}</span>
          </button>
        ))}
      </div>
      {visible < summaries.length && (
        <div className="status-bar" aria-live="polite">
          <span>
            {formatCount(summaries.length - visible)} of {formatCount(summaries.length)} hidden
          </span>
          <button className="text-btn" onClick={() => onShown(ALL_KINDS)}>
            Show all
          </button>
        </div>
      )}
    </div>
  );
}

/** One change: where it is, what changed in a line, and (on Review) a tick once it has been opened. */
export function ChangeRow({
  s,
  current,
  seen,
  onOpen,
}: {
  s: ChangeSummary;
  current: boolean;
  /** Reviewed or not; left out where there's nothing to review (the editor). */
  seen?: boolean;
  onOpen: () => void;
}) {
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
      {seen !== undefined && (
        <span className="change-seen" title={seen ? 'Reviewed' : 'Not reviewed yet'}>
          {seen ? <Check size={15} strokeWidth={2} aria-label="Reviewed" /> : <span className="sr-only">Not reviewed yet</span>}
        </span>
      )}
    </button>
  );
}
