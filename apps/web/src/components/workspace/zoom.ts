// Zooming between the Shelf, the Table and the Desk: one view transition, in which each draft's page travels from
// where it was drawn to where the next view draws it (workspace.css names them while `.ws-zoom` is on <html>).

import { useState } from 'react';
import { flushSync } from 'react-dom';

/**
 * The curve of a zoom between the Table and the chooser: an iPhone app opening and closing (owner, 2026-12-18), a
 * critically damped spring with a 0.5s response over the flight's 560ms, scaled to land exactly. It gets going at once
 * and settles long, where `--ease` starts slow. workspace.css carries the same curve sampled as CSS `linear()`
 * (`.ws-zoom-app`); change one, change both.
 */
export function appCurve(t: number): number {
  const w = (2 * Math.PI) / 0.5;
  const x = (s: number) => 1 - (1 + w * s * 0.56) * Math.exp(-w * s * 0.56);
  return t >= 1 ? 1 : x(Math.max(0, t)) / x(1);
}

/** The latest zoom: one started before the last has finished cuts it short, and that one must not lift its marks. */
let latest = 0;

/** Changes the view with the pages carried across. Without view transitions, or with motion reduced, it just changes. */
export function zoom(update: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
  const root = document.documentElement;
  const id = ++latest;
  root.classList.add('ws-zoom');
  // Into or out of the chooser is quicker than the other zooms, and the same both ways (workspace.css `.ws-zoom-quick`),
  // except to and from the Table: there the page takes the usual flight, on the app curve (`.ws-zoom-app`, appCurve),
  // so the row can be seen scrolling to meet it.
  const fromChooser = !!document.querySelector('.ws-choose');
  const fromTable = !!document.querySelector('.ws-table');
  const t = document.startViewTransition(() => {
    flushSync(update);
    const toChooser = !!document.querySelector('.ws-choose');
    const toTable = !!document.querySelector('.ws-table');
    root.classList.toggle('ws-zoom-quick', (fromChooser || toChooser) && !(fromTable || toTable));
    root.classList.toggle('ws-zoom-app', (fromChooser && toTable) || (fromTable && toChooser));
  });
  // A transition the browser skips (the window resized under it, say) has still changed the view: not an error.
  t.ready.catch(() => {});
  void t.finished.finally(() => id === latest && root.classList.remove('ws-zoom', 'ws-zoom-quick', 'ws-zoom-app'));
}

/**
 * Whether this view was arrived at by a zoom: fixed when it mounts, for as long as it is up. What landed by flight
 * never plays its own entrance, during the flight or (as it would if the flag lifted with the flight) after it.
 */
export function useFlown(): boolean {
  const [flown] = useState(() => document.documentElement.classList.contains('ws-zoom'));
  return flown;
}
