// The head of the side panel that Review and the draft editor share, so the two read as two modes of one screen:
// back to where Review was opened from, the document (an icon, its name, which drafts), and a switch between
// reviewing the changes and editing the next draft. Only what is under it differs: the list of changes in Review,
// the editing tools in Edit.
import { ArrowLeft, Eye, FileText, PenLine } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { time } from '../motion.ts';
import { Segmented, titleCase } from './ui.tsx';

export type PanelMode = 'review' | 'edit';

/** The ways of looking at a draft on the Desk (Workspace): on its own, its changes sorted as a deck of cards, against
 * another draft, or being rewritten into the next one. One draft, in one place; only the lens changes. */
export type Lens = 'read' | 'triage' | 'compare' | 'write';

/**
 * What the lens on screen offers the Desk around it, so the lens switch and the `[` `]` keys can move the reader
 * without losing their place: where the reader is now, and leaving (the panel's sections go out first, then `then`
 * runs with where the reader was).
 */
export interface LensHandle {
  anchor: () => Anchor | null;
  leave: (then: (at: Anchor | null) => void) => void;
  /** Compare side by side: makes the other draft small again before going, so the page is where the next lens has it and
   * the thumbnail can go under it. Resolves once it has; null if there is nothing to do. */
  fold?: () => Promise<void> | null;
}
export type LensRef = RefObject<LensHandle | null>;

/**
 * Where the reader is, handed from one mode to the other so switching moves nothing but the panel: the paragraph at
 * the reading line (its index in the draft and its text, to find it again if paragraphs have come or gone) and how
 * far its top is below the top of the desk.
 */
export interface Anchor {
  index: number;
  text: string;
  offset: number;
  /** The desk was scrolled to its very top: the next one opens at its top too, whatever it adds or leaves out below. */
  top?: boolean;
  /** Come for this paragraph in particular (a clause opened from the Record): it opens in the middle of the desk, lit. */
  found?: boolean;
}

/** How far apart the panel's sections leave, one after another (app.css .review.leaving). */
const LEAVE_STAGGER = 25;
const LEAVE_SECTIONS = 5;

/** How long leaving takes: until the last of the panel's sections has gone. */
export function leaveMs() {
  const out = time('--t-out') || 160;
  return out + LEAVE_STAGGER * (LEAVE_SECTIONS - 1);
}

/**
 * Leaving one mode for the other: `leaving` turns on (app.css .review.leaving: the panel's sections, and Review's
 * floating button, sink and fade out), then `then` runs once they're gone and the other mode comes in. At once under
 * reduced motion. A second request while leaving is ignored. `last`: what is still on its way out by then, to be waited
 * for too, so nothing is taken away partway (Compare's thumbnail).
 */
export function useLeave(): [boolean, (then: () => void, last?: () => Animation[]) => void] {
  const [leaving, setLeaving] = useState(false);
  const timer = useRef(0);
  const up = useRef(true);
  useEffect(() => {
    up.current = true;
    return () => {
      up.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);
  function leave(then: () => void, last?: () => Animation[]) {
    if (timer.current) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return then();
    setLeaving(true);
    timer.current = window.setTimeout(() => {
      const still = last?.() ?? [];
      if (!still.length) return then();
      // Gone from the screen some other way meanwhile (Esc), it leaves for nowhere.
      void Promise.allSettled(still.map((a) => a.finished)).then(() => up.current && then());
    }, leaveMs());
  }
  return [leaving, leave];
}

/** Where a desk's reader is: a third of the way down, as Review's focus line. */
export const READING_LINE = 0.3;

/** Whether a desk is scrolled to its very top (Anchor's `top`). */
export const atTop = (desk: HTMLElement) => desk.scrollTop <= 1;

/** The paragraph an anchor names among `texts`: the one with its text nearest its index, else the one at its index. */
export function findAnchor(texts: string[], anchor: Anchor): number {
  let best = -1;
  texts.forEach((t, i) => {
    if (t === anchor.text && (best < 0 || Math.abs(i - anchor.index) < Math.abs(best - anchor.index))) best = i;
  });
  return best >= 0 ? best : Math.max(0, Math.min(texts.length - 1, anchor.index));
}

export function PanelHead({
  back,
  title,
  sub,
  actions,
  mode,
  onMode,
}: {
  /** Left out on the Desk, whose top bar goes back. */
  back?: { label: string; onBack: () => void };
  /** The document's name: a heading in Review, a field in Edit. */
  title: ReactNode;
  /** Under the name: which drafts. */
  sub: ReactNode;
  /** Beside the name (Review's Export). */
  actions?: ReactNode;
  mode: PanelMode;
  /** Left out on the Desk, whose top bar switches lens. */
  onMode?: (mode: PanelMode) => void;
}) {
  return (
    <div className="side-head">
      {back && (
        <button className="btn ghost page-back side-back" onClick={back.onBack}>
          <ArrowLeft size={15} strokeWidth={1.7} aria-hidden="true" />
          {titleCase(back.label)}
        </button>
      )}
      <div className="side-doc">
        <span className="side-doc-icon" aria-hidden="true">
          <FileText size={20} strokeWidth={1.5} />
        </span>
        <div className="side-doc-text">
          {title}
          <p className="side-sub">{sub}</p>
        </div>
        {actions}
      </div>
      {onMode && (
        <Segmented
          label="Mode"
          value={mode}
          onChange={onMode}
          options={[
            { id: 'review', label: 'Review', icon: <Eye size={14} strokeWidth={1.7} aria-hidden="true" /> },
            { id: 'edit', label: 'Edit', icon: <PenLine size={14} strokeWidth={1.7} aria-hidden="true" /> },
          ]}
        />
      )}
    </div>
  );
}
