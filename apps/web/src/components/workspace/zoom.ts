// Zooming between the Shelf, the Table and the Desk: one view transition, in which each draft's page travels from
// where it was drawn to where the next view draws it (workspace.css names them while `.ws-zoom` is on <html>).

import { useState } from 'react';
import { flushSync } from 'react-dom';

/** The latest zoom: one started before the last has finished cuts it short, and that one must not lift its marks. */
let latest = 0;

/** Changes the view with the pages carried across. Without view transitions, or with motion reduced, it just changes. */
export function zoom(update: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
  const root = document.documentElement;
  const id = ++latest;
  root.classList.add('ws-zoom');
  // Into or out of the chooser is quicker than the other zooms, and the same both ways (workspace.css `.ws-zoom-quick`).
  const fromChooser = !!document.querySelector('.ws-choose');
  const t = document.startViewTransition(() => {
    flushSync(update);
    root.classList.toggle('ws-zoom-quick', fromChooser || !!document.querySelector('.ws-choose'));
  });
  // A transition the browser skips (the window resized under it, say) has still changed the view: not an error.
  t.ready.catch(() => {});
  void t.finished.finally(() => id === latest && root.classList.remove('ws-zoom', 'ws-zoom-quick'));
}

/**
 * Whether this view was arrived at by a zoom: fixed when it mounts, for as long as it is up. What landed by flight
 * never plays its own entrance, during the flight or (as it would if the flag lifted with the flight) after it.
 */
export function useFlown(): boolean {
  const [flown] = useState(() => document.documentElement.classList.contains('ws-zoom'));
  return flown;
}
