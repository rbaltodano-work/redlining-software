// Zooming between the Shelf, the Table and the Desk: one view transition, in which each draft's page travels from
// where it was drawn to where the next view draws it (workspace.css names them while `.ws-zoom` is on <html>).

import { useState } from 'react';
import { flushSync } from 'react-dom';
import { isPhone } from '../../breakpoints.ts';
import { clearThumbs, followFlight } from './thumbBlur.ts';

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

/** Whether Read or Compare is up: a draft on its pages. */
const onPages = () => !!document.querySelector('.review:not(.editor) .viewer');

/**
 * Read or Compare scrolled past its first page: the page most in view flies (to or from Triage's thumbnail, the Table's) in its place, marked
 * `data-vt-front` (workspace.css), rather than one off the top of the screen.
 */
function frontPage() {
  unmarkFront();
  const pane = document.querySelector<HTMLElement>('.ws-stage.page-flies .viewer > .doc-pane:last-child');
  if (!pane) return;
  const view = pane.getBoundingClientRect();
  const top = Math.max(0, view.top);
  const bottom = Math.min(window.innerHeight, view.bottom);
  let front: HTMLElement | null = null;
  let most = 0;
  for (const page of pane.querySelectorAll<HTMLElement>('.page-slot > .doc-page')) {
    const r = page.getBoundingClientRect();
    const seen = Math.min(bottom, r.bottom) - Math.max(top, r.top);
    if (seen > most) [front, most] = [page, seen];
  }
  if (!front) return;
  pane.dataset.vtPaged = '';
  front.dataset.vtFront = '';
}

function unmarkFront() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-vt-paged]')) delete el.dataset.vtPaged;
  for (const el of document.querySelectorAll<HTMLElement>('[data-vt-front]')) delete el.dataset.vtFront;
}

/**
 * Opened from the Record, the pages in view above the one that flies come in from the top of the screen, and those below it from
 * the bottom, in step with it (owner, 2026-12-22): each named on its own for the zoom, with a class for its side, and how
 * far that side has to come (workspace.css `.ws-zoom-lands`).
 */
function besideFront() {
  const front = document.querySelector<HTMLElement>('.doc-page[data-vt-front]');
  const desk = front?.closest('.doc-desk')?.getBoundingClientRect();
  if (!front || !desk) return;
  const pages = [...front.closest('.paged')!.querySelectorAll<HTMLElement>('.page-slot > .doc-page')];
  const at = pages.indexOf(front);
  let above = 0;
  let below = 0;
  pages.forEach((page, i) => {
    const r = page.getBoundingClientRect();
    if (page === front || r.bottom <= desk.top || r.top >= desk.bottom) return;
    if (i < at) above = Math.max(above, r.bottom - desk.top);
    else below = Math.max(below, desk.bottom - r.top);
    page.style.setProperty('view-transition-name', `ws-beside-${i}`);
    page.style.setProperty('view-transition-class', i < at ? 'above' : 'below');
    page.dataset.vtBeside = '';
  });
  // Compare's page beneath comes in with the first page, which lies on it.
  const under = front.closest('.doc-desk')!.querySelector<HTMLElement>('.stack-under');
  const r = under?.getBoundingClientRect();
  if (under && r && at > 0 && r.bottom > desk.top) {
    above = Math.max(above, r.bottom - desk.top);
    under.style.setProperty('view-transition-name', 'ws-beside-under');
    under.style.setProperty('view-transition-class', 'above');
    under.dataset.vtBeside = '';
  }
  document.documentElement.style.setProperty('--vt-above', `${Math.ceil(above)}px`);
  document.documentElement.style.setProperty('--vt-below', `${Math.ceil(below)}px`);
}

function clearBeside() {
  for (const el of document.querySelectorAll<HTMLElement>('[data-vt-beside]')) {
    el.style.removeProperty('view-transition-name');
    el.style.removeProperty('view-transition-class');
    delete el.dataset.vtBeside;
  }
  for (const v of ['--vt-above', '--vt-below', '--vt-shadow']) document.documentElement.style.removeProperty(v);
}

/**
 * Write's page is one sheet as tall as the draft, not a page's shape. The page it flies to is marked `data-vt-sheet`, so
 * the two looks keep their shape and the moving box crops them (workspace.css "Write's sheet") rather than squashing
 * one into the other.
 */
function markSheet(name: string) {
  for (const el of document.querySelectorAll<HTMLElement>('.vt')) {
    if (el.style.getPropertyValue('--vt') === name) el.dataset.vtSheet = '';
  }
}

/** Between one page's start and the next's, opening or closing a project (owner, 2026-12-22; was 70)... */
const STAGGER_MS = 35;
/** ...and the most the last can wait, so a long project's pages don't trail on for seconds. */
const STAGGER_MAX_MS = 210;

/**
 * Starts the pages named, in order, one after another: each page's flight and its crossfade wait the same time, held
 * at their start (`both`) until it comes. In CSS: a delay given by script is forgotten once the page's smear
 * (thumbBlur.ts) has its picture drawn again.
 */
function stagger(names: string[], t: ViewTransition) {
  if (names.length < 2) return;
  const step = Math.min(STAGGER_MS, STAGGER_MAX_MS / (names.length - 1));
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    names
      .map((name, k) => `${['group', 'image-pair', 'old', 'new'].map((part) => `:root.ws-zoom::view-transition-${part}(${name})`).join()} { animation-delay: ${k * step}ms; animation-fill-mode: both; }`)
      .join('\n'),
  );
  document.adoptedStyleSheets.push(sheet);
  const done = () => void (document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet));
  t.finished.then(done, done);
}

/** How far in the view on screen is: the Shelf, a project's Table, a draft's chooser, the Desk. */
function depth(): number {
  return ['.ws-shelf', '.ws-table', '.ws-choose'].findIndex((view) => document.querySelector(view)) + 1 || 4;
}

/** Where the mouse was last, so one lying still can be over a page as it lands. None for a finger, or off the window. */
let mouse: { x: number; y: number } | null = null;
if (typeof window !== 'undefined') {
  const note = (e: PointerEvent) => {
    mouse = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY };
  };
  window.addEventListener('pointermove', note, { passive: true, capture: true });
  window.addEventListener('pointerdown', note, { passive: true, capture: true });
  document.documentElement.addEventListener('pointerleave', () => (mouse = null));
}

/** The control drawn at a point, by where each is laid out: during a zoom the browser finds only <html> there. */
function controlAt(x: number, y: number): HTMLElement | null {
  let found: HTMLElement | null = null;
  for (const el of document.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), label')) {
    const b = el.getBoundingClientRect();
    if (x >= b.left && x < b.right && y >= b.top && y < b.bottom && el.checkVisibility({ visibilityProperty: true })) found = el;
  }
  return found;
}

/**
 * Lets the view arrived at be used while the pages are still flying to it. A view transition takes every pointer event
 * for <html> until it is done, whatever CSS says, so what is under the pointer is worked out here: it is marked
 * `data-hover` (styled as `:hover` is, workspace.css), and a click on it ends the flight and goes through to it.
 */
function passPointer(t: ViewTransition) {
  const root = document.documentElement;
  let over: HTMLElement | null = null;
  let flying = true;
  let pressed = false;
  const mark = (el: HTMLElement | null) => {
    if (el === over) return;
    over?.removeAttribute('data-hover');
    el?.setAttribute('data-hover', '');
    over = el;
    root.classList.toggle('ws-zoom-over', !!el);
  };
  // As the mouse moves, and every so often while it is still: the row may be scrolling under it to meet the page. Not every
  // frame, as it goes over every control on the page.
  let looked = 0;
  let at: typeof mouse = null;
  const look = (now: number) => {
    if (!flying) return;
    if (now - looked >= (mouse === at ? 100 : 50)) {
      looked = now;
      at = mouse;
      mark(mouse && controlAt(mouse.x, mouse.y));
    }
    requestAnimationFrame(look);
  };
  const onDown = (e: PointerEvent) => {
    pressed = flying && e.button === 0 && e.target === root;
  };
  const onClick = (e: MouseEvent) => {
    // The second click of a double-click on the way out isn't meant for what has come up under it. A press during the
    // flight let go after it still arrives here on <html>, so it counts too.
    if (!pressed || e.target !== root || e.detail > 1) return;
    pressed = false;
    const { clientX: x, clientY: y } = e;
    if (!controlAt(x, y)) return;
    t.skipTransition();
    const go = () => {
      // Not focused as a click would: focus given by script can count as the keyboard's, and draws the ring.
      document.elementFromPoint(x, y)?.closest<HTMLElement>('button, a[href], input, label')?.click();
    };
    void t.finished.then(go, go);
  };
  window.addEventListener('pointerdown', onDown, true);
  window.addEventListener('click', onClick, true);
  void t.ready.then(() => look(performance.now()), () => {});
  void t.finished.finally(() => {
    flying = false;
    root.classList.remove('ws-zoom-over');
    // The browser's own hover takes over with the mouse's next move; let go before that and the page would dip.
    const handOver = () => {
      mark(null);
      window.removeEventListener('pointermove', handOver);
      root.removeEventListener('pointerleave', handOver);
    };
    window.addEventListener('pointermove', handOver);
    root.addEventListener('pointerleave', handOver);
    // Long enough for a press begun in the flight to be let go.
    setTimeout(() => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('click', onClick, true);
    }, 1000);
  });
}

/**
 * Changes the view with the pages carried across. Without view transitions, or with motion reduced, it just changes.
 * `flies`: the one page that will fly, when the zoom leaves the Table for one draft; the Table's other pages then
 * shrink away with the rest of it (workspace.css `.ws-zoom-open`).
 */
export function zoom(update: () => void, flies?: string) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
  const root = document.documentElement;
  const id = ++latest;
  root.classList.add('ws-zoom');
  clearThumbs();
  // Into or out of the chooser is quicker than the other zooms, and the same both ways (workspace.css `.ws-zoom-quick`),
  // except to and from the Table: there the page takes the usual flight, on the app curve (`.ws-zoom-app`, appCurve),
  // so the row can be seen scrolling to meet it, and the Table shrinks away behind it or grows back (`.ws-zoom-open`,
  // `.ws-zoom-close`), as a phone's home screen does behind an app opening and closing.
  const fromShelf = !!document.querySelector('.ws-shelf');
  const fromChooser = !!document.querySelector('.ws-choose');
  const fromTable = !!document.querySelector('.ws-table');
  const fromTriage = !!document.querySelector('.tri-page');
  if (onPages()) frontPage();
  /** The draft on Write's sheet, when leaving Write: its page's name. */
  const sheet = document.querySelector('.editor-sheet')?.closest<HTMLElement>('.ws-stage')?.style.getPropertyValue('--vt-subject');
  const before = pageNames();
  const from = depth();
  let outward = false;
  /** The pages that spread or gather, in the order they start (the new view's: oldest first). */
  let staggered: string[] = [];
  if (fromTable && flies) {
    stillBut(new Set([flies]));
    part(draftOf(flies));
  }
  clearBeside();
  // The shadow the page has as it sets off, lifted out of the pile or not: it fades out over the whole flight, where the
  // page's old picture, which has it too, is gone early on.
  const flier = flies && [...document.querySelectorAll<HTMLElement>('.vt')].find((el) => el.style.getPropertyValue('--vt') === flies);
  if (flier) root.style.setProperty('--vt-shadow', getComputedStyle(flier).boxShadow);
  const t = document.startViewTransition(async () => {
    flushSync(update);
    // Read and Compare scroll to where the reader was once its pages are laid out, in an effect after that render: let it, so the
    // page marked below is the one in view.
    const toPages = onPages();
    if ((fromTriage || flies) && toPages) await new Promise((done) => setTimeout(done));
    outward = depth() < from;
    const toChooser = !!document.querySelector('.ws-choose');
    const toTable = !!document.querySelector('.ws-table');
    // Back on the Table from the chooser, only the page that was in front flies home.
    if (fromChooser && toTable) {
      stillBut(before);
      part(draftOf([...before][0]));
    }
    if (sheet) markSheet(sheet);
    // The page is marked as each view is up: opened from the Record at a clause, that is the page the pile's grows into.
    if ((fromTriage || flies) && toPages) frontPage();
    if (flies && toPages) besideFront();
    root.classList.toggle('ws-zoom-lands', !!flies && toPages);
    // Between Triage and Read or Write, on the Desk: as quick as from the chooser.
    const lenses = from === 4 && depth() === 4 && fromTriage !== !!document.querySelector('.tri-page');
    root.classList.toggle('ws-zoom-quick', lenses || ((fromChooser || toChooser) && !(fromTable || toTable)));
    root.classList.toggle('ws-zoom-app', (fromChooser && toTable) || (fromTable && (toChooser || !!flies)));
    root.classList.toggle('ws-zoom-open', fromTable && !!flies);
    root.classList.toggle('ws-zoom-close', fromChooser && toTable);
    // A project opened or closed: its pages spread from the pile into the row, or gather back, quicker than the
    // usual flight (workspace.css `.ws-zoom-spread`) and one after another (stagger).
    const spread = (fromShelf && toTable) || (fromTable && !!document.querySelector('.ws-shelf'));
    root.classList.toggle('ws-zoom-spread', spread);
    if (spread) staggered = [...pageNames()].filter((name) => before.has(name));
  });
  // A transition the browser skips (the window resized under it, say) has still changed the view: not an error.
  t.ready.then(() => {
    stagger(staggered, t);
    followFlight(t);
  }, () => {});
  // Going back out only: on the way in, a double-click's second click would press whatever came up under it.
  void t.updateCallbackDone.then(() => outward && passPointer(t), () => {});
  void t.finished.finally(() => {
    for (const el of document.querySelectorAll<HTMLElement>('[data-vt-still]')) delete el.dataset.vtStill;
    // Not a later zoom's marks, if one has cut this short.
    if (id === latest) {
      unmarkFront();
      clearBeside();
      for (const el of document.querySelectorAll<HTMLElement>('[data-vt-sheet]')) delete el.dataset.vtSheet;
    }
    for (const el of document.querySelectorAll<HTMLElement>('[data-vt-part]')) {
      el.style.removeProperty('view-transition-name');
      el.style.removeProperty('view-transition-class');
      delete el.dataset.vtPart;
    }
    if (id === latest) root.classList.remove('ws-zoom', 'ws-zoom-quick', 'ws-zoom-app', 'ws-zoom-open', 'ws-zoom-close', 'ws-zoom-spread', 'ws-zoom-lands');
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
