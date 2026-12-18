// Zooming between the Shelf, the Table and the Desk: one view transition, in which each draft's page travels from
// where it was drawn to where the next view draws it (workspace.css names them while `.ws-zoom` is on <html>).

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { isPhone } from '../../breakpoints.ts';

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

/** The names of the pages drawn now (`.vt`, their `--vt`). */
function pageNames(): Set<string> {
  return new Set([...document.querySelectorAll<HTMLElement>('.vt')].map((el) => el.style.getPropertyValue('--vt')));
}

/** Leaves every page but those named in `flies` out of the zoom (`data-vt-still`): they go with the view they are on. */
function stillBut(flies: Set<string>) {
  for (const el of document.querySelectorAll<HTMLElement>('.vt')) {
    if (!flies.has(el.style.getPropertyValue('--vt'))) el.dataset.vtStill = '';
  }
}

/** The Table's draft (its whole place in the row: page and caption) whose page is named `name`. */
function draftOf(name: string | undefined): Element | null {
  if (!name) return null;
  const page = [...document.querySelectorAll<HTMLElement>('.ws-table .vt')].find((el) => el.style.getPropertyValue('--vt') === name);
  return page?.closest('.tb-draft') ?? null;
}

/**
 * On a phone, where the row is a carousel (phone.css), the drafts either side of the one that flies part from it: as
 * its page grows into the chooser they slide away outwards, left ones left and right ones right, and back on the Table
 * they slide in from the sides to meet it. Each is named on its own for the zoom (rather than going with the rest of
 * the Table, which shrinks towards the middle and so drew them in), with a class for its side (phone.css
 * `.part-left`, `.part-right`). Drafts being written and the next draft's slot go too.
 */
function part(draft: Element | null) {
  const row = draft?.parentElement;
  if (!draft || !row || !isPhone()) return;
  let side = 'left';
  let n = 0;
  for (const el of row.querySelectorAll<HTMLElement>(':scope > .tb-draft')) {
    if (el === draft) {
      side = 'right';
      continue;
    }
    el.style.setProperty('view-transition-name', `tb-part-${n++}`);
    el.style.setProperty('view-transition-class', `part-${side}`);
    el.dataset.vtPart = '';
  }
}

/** Between one page's start and the next's, opening or closing a project (owner, 2026-12-18)... */
const STAGGER_MS = 70;
/** ...and the most the last can wait, so a long project's pages don't trail on for seconds. */
const STAGGER_MAX_MS = 420;

/**
 * Starts the pages named, in order, one after another: each page's flight and its crossfade wait the same time, held
 * at their start (`fill: both`) until it comes.
 */
function stagger(names: string[]) {
  if (names.length < 2) return;
  const step = Math.min(STAGGER_MS, STAGGER_MAX_MS / (names.length - 1));
  const order = new Map(names.map((name, k) => [name, k]));
  for (const a of document.getAnimations()) {
    const pseudo = a.effect instanceof KeyframeEffect ? a.effect.pseudoElement : null;
    const name = pseudo?.match(/^::view-transition-(?:group|old|new|image-pair)\((.+)\)$/)?.[1];
    const k = name === undefined ? undefined : order.get(name);
    if (k) a.effect!.updateTiming({ delay: k * step, fill: 'both' });
  }
}

/**
 * Changes the view with the pages carried across. Without view transitions, or with motion reduced, it just changes.
 * `flies`: the one page that will fly, when the zoom leaves the Table for the chooser; the Table's other pages then
 * shrink away with the rest of it (workspace.css `.ws-zoom-open`).
 */
export function zoom(update: () => void, flies?: string) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
  const root = document.documentElement;
  const id = ++latest;
  root.classList.add('ws-zoom');
  // Into or out of the chooser is quicker than the other zooms, and the same both ways (workspace.css `.ws-zoom-quick`),
  // except to and from the Table: there the page takes the usual flight, on the app curve (`.ws-zoom-app`, appCurve),
  // so the row can be seen scrolling to meet it, and the Table shrinks away behind it or grows back (`.ws-zoom-open`,
  // `.ws-zoom-close`), as a phone's home screen does behind an app opening and closing.
  const fromShelf = !!document.querySelector('.ws-shelf');
  const fromChooser = !!document.querySelector('.ws-choose');
  const fromTable = !!document.querySelector('.ws-table');
  const before = pageNames();
  /** The pages that spread or gather, in the order they start (the new view's: oldest first). */
  let staggered: string[] = [];
  if (fromTable && flies) {
    stillBut(new Set([flies]));
    part(draftOf(flies));
  }
  const t = document.startViewTransition(() => {
    flushSync(update);
    const toChooser = !!document.querySelector('.ws-choose');
    const toTable = !!document.querySelector('.ws-table');
    // Back on the Table from the chooser, only the page that was in front flies home.
    if (fromChooser && toTable) {
      stillBut(before);
      part(draftOf([...before][0]));
    }
    root.classList.toggle('ws-zoom-quick', (fromChooser || toChooser) && !(fromTable || toTable));
    root.classList.toggle('ws-zoom-app', (fromChooser && toTable) || (fromTable && toChooser));
    root.classList.toggle('ws-zoom-open', fromTable && toChooser && !!flies);
    root.classList.toggle('ws-zoom-close', fromChooser && toTable);
    // A project opened or closed: its pages spread from the pile into the row, or gather back, quicker than the
    // usual flight (workspace.css `.ws-zoom-spread`) and one after another (stagger).
    const spread = (fromShelf && toTable) || (fromTable && !!document.querySelector('.ws-shelf'));
    root.classList.toggle('ws-zoom-spread', spread);
    if (spread) staggered = [...pageNames()].filter((name) => before.has(name));
  });
  // A transition the browser skips (the window resized under it, say) has still changed the view: not an error.
  t.ready.then(() => stagger(staggered), () => {});
  void t.finished.finally(() => {
    for (const el of document.querySelectorAll<HTMLElement>('[data-vt-still]')) delete el.dataset.vtStill;
    for (const el of document.querySelectorAll<HTMLElement>('[data-vt-part]')) {
      el.style.removeProperty('view-transition-name');
      el.style.removeProperty('view-transition-class');
      delete el.dataset.vtPart;
    }
    if (id === latest) root.classList.remove('ws-zoom', 'ws-zoom-quick', 'ws-zoom-app', 'ws-zoom-open', 'ws-zoom-close', 'ws-zoom-spread');
  });
}

/**
 * Whether this view was arrived at by a zoom: fixed when it mounts, for as long as it is up. What landed by flight
 * never plays its own entrance, during the flight or (as it would if the flag lifted with the flight) after it.
 */
export function useFlown(): boolean {
  const [flown] = useState(() => document.documentElement.classList.contains('ws-zoom'));
  return flown;
}
