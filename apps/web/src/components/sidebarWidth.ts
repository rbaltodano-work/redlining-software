// The sidebar's width, and whether it is folded down to its icons (design system §3 "The sidebar navigates"; ported
// from Prodometer's app/sidebarWidth.ts).
//
// Its right edge is a handle. Dragging it resizes the sidebar between MIN and MAX; dragging it in past FOLD_AT folds
// the sidebar to its icons (FOLDED wide), and dragging back out unfolds it to where the pointer is. Folding and
// unfolding ease over --t-move, even in the middle of a drag; plain resizing follows the pointer. The keyboard does
// the same on the focused handle: ← and → resize by STEP, ← at MIN folds, Enter or Space folds or unfolds, Home folds
// and End goes to MAX. A double-click on the handle folds or unfolds too. Under NARROW the sidebar is always folded.
//
// The shown width is --sidebar-w on <html>; the pages sit right of it (--nav-w). It is this viewer's preference,
// kept in localStorage, and put in place before the first paint (main.tsx).

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

/** Folded to its icons: the rail's width. */
export const FOLDED = 64;
export const MIN = 200;
export const MAX = 360;
/** --sidebar-w in tokens.css. */
export const DEFAULT_WIDTH = 232;
/** Dragged (or let go of) left of this, the sidebar folds. */
export const FOLD_AT = 132;
/** One press of ← or →. */
export const STEP = 16;
/** Narrower windows always show the sidebar folded. */
const NARROW = '(max-width: 800px)';

export interface SidebarWidth {
  /** The width when unfolded, between MIN and MAX. Kept while folded, to unfold to. */
  width: number;
  folded: boolean;
}

export const DEFAULT_SIDEBAR: SidebarWidth = { width: DEFAULT_WIDTH, folded: false };

const KEY = 'redline.sidebar-width.v1';

export const clampWidth = (width: number) => Math.min(MAX, Math.max(MIN, Math.round(width)));

/** Turns whatever was stored into a width and a fold: a usable width, and folded only if it says so. */
export function normalizeSidebar(value: unknown): SidebarWidth {
  const record = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  const width = typeof record.width === 'number' && Number.isFinite(record.width) ? clampWidth(record.width) : DEFAULT_WIDTH;
  return { width, folded: record.folded === true };
}

/** How wide the sidebar is drawn. */
export const shownWidth = (state: SidebarWidth, narrow = false) => (state.folded || narrow ? FOLDED : state.width);

/** What a key on the focused handle does, or null for a key it does not use. */
export function keyStep(state: SidebarWidth, key: string): SidebarWidth | null {
  switch (key) {
    case 'Enter':
    case ' ':
      return { ...state, folded: !state.folded };
    case 'ArrowRight':
      return state.folded ? { ...state, folded: false } : { ...state, width: clampWidth(state.width + STEP) };
    case 'ArrowLeft':
      if (state.folded) return state;
      return state.width <= MIN ? { ...state, folded: true } : { ...state, width: clampWidth(state.width - STEP) };
    case 'Home':
      return { ...state, folded: true };
    case 'End':
      return { width: MAX, folded: false };
    default:
      return null;
  }
}

/** Where a drag puts the sidebar, with its edge at `x`. Folded, it keeps the width it had when the drag began. */
export function dragStep(x: number, startWidth: number): SidebarWidth {
  return x < FOLD_AT ? { width: startWidth, folded: true } : { width: clampWidth(x), folded: false };
}

// ---- Storage --------------------------------------------------------------

export function readSidebar(): SidebarWidth {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? normalizeSidebar(JSON.parse(raw)) : DEFAULT_SIDEBAR;
  } catch {
    return DEFAULT_SIDEBAR; // unreadable or unavailable storage: the usual width
  }
}

export function saveSidebar(state: SidebarWidth): void {
  const normalized = normalizeSidebar(state);
  try {
    if (normalized.width === DEFAULT_WIDTH && !normalized.folded) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(normalized));
  } catch {
    // The width simply does not persist.
  }
}

// ---- Layout ---------------------------------------------------------------

/** While the edge is dragged: no easing on the width, and the resize cursor everywhere. */
const RESIZING = 'sidebar-resizing';

const isNarrow = () => typeof matchMedia === 'function' && matchMedia(NARROW).matches;

function setWidth(state: SidebarWidth, narrow = isNarrow()) {
  document.documentElement.style.setProperty('--sidebar-w', `${shownWidth(state, narrow)}px`);
}

/** Puts the remembered width in place at once, without easing to it: on load, before anything is drawn. */
export function restoreSidebar(state: SidebarWidth = readSidebar()): void {
  const root = document.documentElement;
  root.classList.add(RESIZING);
  setWidth(state);
  void getComputedStyle(root).getPropertyValue('--sidebar-w');
  root.classList.remove(RESIZING);
}

/** --t-move, the fold's length, in milliseconds (0 under reduced motion). */
function foldDuration(): number {
  const ms = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t-move'));
  return Number.isFinite(ms) ? ms : 0;
}

export function useSidebarWidth() {
  const [state, setState] = useState<SidebarWidth>(readSidebar);
  const [narrow, setNarrow] = useState(isNarrow);
  const latest = useRef(state);
  /** Where on the handle it was caught, the width before the drag, and the fold's length. */
  const drag = useRef<{ dx: number; startWidth: number; foldMs: number } | null>(null);
  const snapTimer = useRef(0);

  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(NARROW);
    const onChange = () => {
      setNarrow(mq.matches);
      setWidth(latest.current, mq.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Into the layout at once; into storage when a drag is over, not on every pointer move.
  const set = (next: SidebarWidth, save = true) => {
    const was = latest.current;
    latest.current = next;
    setState(next);
    // Folding or unfolding eases, even mid-drag: "follow the pointer" is lifted for as long as the fold takes.
    if (was.folded !== next.folded && drag.current) {
      const root = document.documentElement;
      root.classList.remove(RESIZING);
      window.clearTimeout(snapTimer.current);
      snapTimer.current = window.setTimeout(() => {
        if (drag.current) root.classList.add(RESIZING);
      }, drag.current.foldMs);
    }
    setWidth(next);
    if (save) saveSidebar(next);
  };
  useEffect(() => () => window.clearTimeout(snapTimer.current), []);

  const toggle = () => set({ ...latest.current, folded: !latest.current.folded });
  const unfold = () => latest.current.folded && set({ ...latest.current, folded: false });

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { dx: shownWidth(latest.current) - event.clientX, startWidth: latest.current.width, foldMs: foldDuration() };
    document.documentElement.classList.add(RESIZING);
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    const next = dragStep(event.clientX + drag.current.dx, drag.current.startWidth);
    const now = latest.current;
    if (next.folded !== now.folded || (!next.folded && next.width !== now.width)) set(next, false);
  };
  const end = (event: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    drag.current = null;
    window.clearTimeout(snapTimer.current);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    document.documentElement.classList.remove(RESIZING);
    saveSidebar(latest.current);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = keyStep(latest.current, event.key);
    if (!next) return;
    event.preventDefault();
    set(next);
  };

  const shown = shownWidth(state, narrow);
  return {
    folded: state.folded || narrow,
    narrow,
    unfold,
    handleProps: {
      role: 'separator' as const,
      tabIndex: 0,
      'aria-orientation': 'vertical' as const,
      'aria-label': 'Sidebar width',
      'aria-description': 'Drag, or use the arrow keys. Enter folds the sidebar to its icons or unfolds it.',
      'aria-valuemin': FOLDED,
      'aria-valuemax': MAX,
      'aria-valuenow': shown,
      'aria-valuetext': state.folded ? 'Folded to icons' : `${shown} pixels`,
      onPointerDown,
      onPointerMove,
      onPointerUp: end,
      onPointerCancel: end,
      onDoubleClick: toggle,
      onKeyDown,
    },
  };
}
