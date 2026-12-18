// The list of changes, shared by Review and the draft editor: which kinds to show (also the legend), and one row per
// changed paragraph (where, what changed in a line, a tick once reviewed). A moved paragraph says where it went or came
// from; an edit that changed no words says what it did change (spacing, quotes...), and those can be hidden (git diff -w).
import type { ChangeSummary, Noise } from '@redline/diff-core';
import { Check, Flag } from 'lucide-react';
import { useRef, type CSSProperties, type ReactNode } from 'react';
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

/** What an edit that changed no words changed, as a tag. */
export const NOISE_LABEL: Record<Noise, string> = {
  formatting: 'Formatting only',
  spacing: 'Spacing only',
  quotes: 'Quotes only',
  case: 'Capitals only',
  numbering: 'Number only',
};

/** A row's tag: moved, added or removed, or what an edit that changed no words changed. */
function rowTag(s: ChangeSummary): string | null {
  if (s.moved) return s.kind === 'insert' ? 'Moved here' : 'Moved away';
  if (s.noise) return NOISE_LABEL[s.noise];
  return s.kind === 'modify' ? null : KIND_LABEL[s.kind];
}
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
  noise,
}: {
  summaries: ChangeSummary[];
  shown: Record<Kind, boolean>;
  onShown: (shown: Record<Kind, boolean>) => void;
  /** Edits that changed no words: whether they're hidden, and the switch. Left out where they can't be hidden. */
  noise?: { hidden: boolean; onHidden: (hidden: boolean) => void };
}) {
  const counts = countKinds(summaries);
  const noisy = summaries.filter((s) => s.noise).length;
  const visible = summaries.filter((s) => shown[s.kind] && !(noise?.hidden && s.noise)).length;
  const hidden = summaries.length - visible;
  // The status bar folds away rather than vanishing, still saying how many were hidden while it goes.
  const lastHidden = useRef(hidden);
  if (hidden > 0) lastHidden.current = hidden;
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
        {noise && noisy > 0 && (
          <button
            className={noise.hidden ? 'chip' : 'chip on'}
            aria-pressed={!noise.hidden}
            style={{ '--c': 'var(--t-gray-dot)' } as CSSProperties}
            title="Edits that change only spacing, quotes, capitals, a clause number or formatting"
            onClick={() => noise.onHidden(!noise.hidden)}
          >
            <span className="swatch" aria-hidden="true" />
            No word changed <span className="kind-count">{formatCount(noisy)}</span>
          </button>
        )}
      </div>
      <div className={hidden > 0 ? 'fold' : 'fold out'} aria-hidden={hidden === 0 || undefined} inert={hidden === 0}>
        <div className="fold-inner">
          <div className="status-bar" aria-live="polite">
            <span>
              {formatCount(lastHidden.current)} of {formatCount(summaries.length)} hidden
            </span>
            <button
              className="text-btn"
              onClick={() => {
                onShown(ALL_KINDS);
                noise?.onHidden(false);
              }}
            >
              Show all
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A row of the list. Rows a filter hides stay in the list and fold away (and back) rather than vanishing, so the rows
 * around them slide to close or open the gap (app.css .fold). */
export function ChangeItem({ hidden, style, children }: { hidden: boolean; style?: CSSProperties; children: ReactNode }) {
  return (
    <li className={hidden ? 'fold out' : 'fold'} style={style} aria-hidden={hidden || undefined} inert={hidden}>
      <div className="fold-inner">{children}</div>
    </li>
  );
}

/** One change: where it is, what changed in a line, and (on Review) a tick once it has been opened. */
export function ChangeRow({
  s,
  current,
  seen,
  flag,
  line,
  onOpen,
}: {
  s: ChangeSummary;
  current: boolean;
  /** Reviewed or not; left out where there's nothing to review (the editor). */
  seen?: boolean;
  /** Flagged in Triage, to read properly: with its note, if one was written. */
  flag?: { note?: string };
  /** In place of the words changed (Triage's card of several edits that change no words). */
  line?: ReactNode;
  onOpen: () => void;
}) {
  return (
    <button className={current ? 'change-row current' : 'change-row'} aria-current={current || undefined} onClick={onOpen}>
      <span className="change-kind" style={{ '--c': KIND_COLOR[s.kind] } as CSSProperties} aria-hidden="true" />
      <span className="change-main">
        <span className="change-where">
          <span className="change-where-text">{s.clause ?? `Paragraph ${s.paragraph}`}</span>
          {rowTag(s) && <span className={s.moved ? 'mini-tag moved' : 'mini-tag'}>{rowTag(s)}</span>}
        </span>
        {line ? (
          <span className="change-line">{line}</span>
        ) : s.moved ? (
          <span className="change-line moved">
            {s.kind === 'insert' ? `From paragraph ${formatCount(s.moved.paragraph)} of the earlier draft` : `To paragraph ${formatCount(s.moved.paragraph)} of the later draft`}
          </span>
        ) : (
          <span className="change-line">
            {s.removed && <del>{s.removed}</del>}
            {s.removed && s.added && <span className="change-arrow"> → </span>}
            {s.added && <ins>{s.added}</ins>}
          </span>
        )}
      </span>
      {flag && (
        <span className="change-flag" title={flag.note ? `Pushed back in Triage: ${flag.note}` : 'Pushed back in Triage'}>
          <Flag size={13} strokeWidth={2} aria-label={flag.note ? `Pushed back: ${flag.note}` : 'Pushed back'} />
        </span>
      )}
      {seen !== undefined && (
        <span className="change-seen" title={seen ? 'Reviewed' : 'Not reviewed yet'}>
          {seen ? <Check size={15} strokeWidth={2} aria-label="Reviewed" /> : <span className="sr-only">Not reviewed yet</span>}
        </span>
      )}
    </button>
  );
}
