// A list that folds open and closed with motion: the comparisons under Comparisons in the sidebar (ported from
// Prodometer's ui/useFold.ts). The styles do the moving (components.css, .nav-sub[data-motion]); this keeps the list
// on the page while it plays its way out, and says which way it is going.
//
// `motion` is 'opening' or 'closing' while that plays and null otherwise. Closing waits for every animation in the
// list before taking it out; with nothing to wait for (reduced motion) it goes at once.
import { useCallback, useEffect, useRef, useState } from 'react';

export type FoldMotion = 'opening' | 'closing' | null;

export function useFold<T extends HTMLElement>(initiallyOpen = true) {
  const [open, setOpen] = useState(initiallyOpen);
  const [motion, setMotion] = useState<FoldMotion>(null);
  const ref = useRef<T>(null);

  const toggle = useCallback(() => {
    setMotion(open ? 'closing' : 'opening');
    setOpen(!open);
  }, [open]);

  useEffect(() => {
    if (motion === null) return;
    const list = ref.current;
    const animations = list && typeof list.getAnimations === 'function' ? list.getAnimations({ subtree: true }) : [];
    if (animations.length === 0) {
      setMotion(null);
      return;
    }
    let current = true;
    void Promise.allSettled(animations.map((a) => a.finished)).then(() => {
      if (current) setMotion(null);
    });
    return () => {
      current = false;
    };
  }, [motion]);

  return { open, motion, toggle, ref, shown: open || motion === 'closing' };
}
