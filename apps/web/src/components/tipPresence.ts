// A pointer-following tip's coming and going. It fades in when it first shows (CSS: .timeline-tip's @starting-style)
// and, put away, stays on screen a moment longer, still trailing the pointer, while it fades out (`leaving`). Shown again
// before the fade ends, it comes straight back from where the fade had got to.
import { useEffect, useState } from 'react';
import { time } from '../motion.ts';

/**
 * What a tip shows: `value` while there is one; once it turns null, the last value for as long as the fade-out takes,
 * with `leaving` set (put a `leaving` class on the tip). Then null. Compare `shown` to null, not for truthiness: an
 * index of 0 is a tip to show.
 */
export function useTipPresence<T>(value: T | null): { shown: T | null; leaving: boolean } {
  const [was, setWas] = useState(value);
  const [gone, setGone] = useState<T | null>(null);
  if (value !== was) {
    setWas(value);
    setGone(value === null ? was : null);
  }
  useEffect(() => {
    if (gone === null) return;
    // As long as the CSS takes to fade it out (0 under reduce-motion).
    const t = window.setTimeout(() => setGone(null), time('--t-popup'));
    return () => window.clearTimeout(t);
  }, [gone]);
  return value !== null ? { shown: value, leaving: false } : { shown: gone, leaving: gone !== null };
}
