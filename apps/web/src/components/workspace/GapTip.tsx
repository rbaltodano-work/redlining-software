// The Table's card for the round under the pointer, between two pages.
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Odometer } from '../TimelinePage.tsx';
import { plural } from '../ui.tsx';

/**
 * Keeps a card above the pointer, trailing it as if on a short string (each frame it closes a share of the gap), inside
 * the window; under the pointer where there is no room above. Put the ref on the card.
 */
export function useTrailing(pointer: RefObject<{ x: number; y: number }>) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = { ...pointer.current };
    let raf = 0;
    const step = () => {
      const t = pointer.current;
      const k = reduce ? 1 : 0.2;
      at.x += (t.x - at.x) * k;
      at.y += (t.y - at.y) * k;
      const w = el.offsetWidth;
      el.style.left = `${Math.max(8, Math.min(at.x - w / 2, window.innerWidth - w - 8))}px`;
      const above = at.y - el.offsetHeight - 16;
      el.style.top = `${above >= 8 ? above : at.y + 20}px`;
      raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [pointer]);
  return ref;
}

/**
 * A round in the timeline's dark card (app.css .timeline-tip): its words added and removed, rolling like an odometer,
 * the draft it led to, a line of detail, and how many of its changes are still to read.
 */
export function GapTip({
  pointer,
  added,
  removed,
  unseen,
  to,
  detail,
  leaving = false,
}: {
  pointer: MutableRefObject<{ x: number; y: number }>;
  added: number;
  removed: number;
  unseen: number;
  to: string;
  /** A quieter line under the drafts. */
  detail?: string;
  /** Fading out (useTipPresence). */
  leaving?: boolean;
}) {
  const ref = useTrailing(pointer);
  return createPortal(
    <div className={leaving ? 'timeline-tip gap-tip leaving' : 'timeline-tip gap-tip'} ref={ref} aria-hidden="true">
      <span className="timeline-diff">
        {added === 0 && removed === 0 ? (
          'No changes'
        ) : (
          <>
            <span className="added">
              +<Odometer value={added} />
            </span>
            <span className="removed">
              −<Odometer value={removed} />
            </span>
          </>
        )}
      </span>
      <span className="timeline-tip-date">→ {to}</span>
      {detail && <span className="timeline-source">{detail}</span>}
      {unseen > 0 && <span className="gap-tip-due">{plural(unseen, 'change')} to read</span>}
    </div>,
    document.body,
  );
}
