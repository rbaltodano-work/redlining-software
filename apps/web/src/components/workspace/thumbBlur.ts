// Motion blur on every page thumbnail (DraftPage.tsx PageSheet), whatever moves it (owner, 2026-12-22): flying between
// views, spreading from a pile and gathering back, sliding in the chooser, coming out of the Record's pile, lifting under
// the pointer, turning, growing or rising in. Rather than each of those saying how fast it goes, a page on the move is
// looked at every frame, and smeared by how far it went since the last (smear.ts).
//
// CSS transitions and animations start it by themselves (`watchThumbs`, once); what moves pages by script says so
// (`followThumbs`); a view transition flies pictures of them, followed by `followFlight`. The reader's own
// scrolling and swiping stays sharp. Off under reduce-motion, and on a machine that can't keep up (effects.ts).
import { ease } from '../useScrollGate.ts';
import { isLite, keptUp, struggled } from './effects.ts';
import { frameCheck } from './frameCheck.ts';
import { between, isClear, LONGEST, smearOf, WIDEST, type Place, type Smear } from './smear.ts';
import { appCurve } from './zoom.ts';

const SVG = 'http://www.w3.org/2000/svg';
/** Halvings of the streak: 2 to this many copies of the page, evenly along it. At most 2px apart, so they read as one. */
const HALVINGS = 3;
/** Room round a page for its shadow (px of its own)... */
const SHADOW = 60;
/** ...and the most it needs with its smear (px on screen): further off the screen than this, none of it shows. */
const ROOM = LONGEST / 2 + 3 * WIDEST + SHADOW;
/** A page with more px of its own than this (a whole page of Read or Write, not a thumbnail) is too much to lay over itself
 * again and again each frame: its streak is one more spread, across and down. */
const LARGE = 450_000;
/** A gap this long between frames (ms) says nothing about the speed. */
const PAUSE = 100;
/** The longest any one movement is followed for (ms). */
const MOST = 2000;

/** A filter smearing along any line, which `blur()` and feGaussianBlur can't: the page over itself half the streak along,
 * then that over itself a quarter along, and so on; then the spread. */
class Filter {
  private static layer: SVGSVGElement | null = null;
  private static made = 0;
  private readonly el = document.createElementNS(SVG, 'filter');
  private readonly offsets: SVGFEOffsetElement[] = [];
  private readonly gauss = document.createElementNS(SVG, 'feGaussianBlur');
  private room = '';
  private drawn = '';
  private readonly large: boolean;
  readonly url: string;

  constructor(large: boolean) {
    this.large = large;
    this.el.id = `thumb-blur-${++Filter.made}`;
    this.url = `url(#${this.el.id})`;
    this.el.setAttribute('color-interpolation-filters', 'sRGB');
    const offset = (from: string, result: string) => {
      const o = document.createElementNS(SVG, 'feOffset');
      o.setAttribute('in', from);
      o.setAttribute('result', result);
      this.offsets.push(o);
      this.el.append(o);
    };
    // Back by half the streak first, so it reaches as far behind the page as ahead of it.
    if (!large) offset('SourceGraphic', 'on0');
    for (let i = 0; !large && i < HALVINGS; i++) {
      offset(`on${i}`, `off${i}`);
      const both = document.createElementNS(SVG, 'feComposite');
      for (const [k, v] of Object.entries({ in: `on${i}`, in2: `off${i}`, operator: 'arithmetic', k1: '0', k2: '0.5', k3: '0.5', k4: '0', result: `on${i + 1}` })) both.setAttribute(k, v);
      this.el.append(both);
    }
    this.gauss.setAttribute('in', large ? 'SourceGraphic' : `on${HALVINGS}`);
    this.el.append(this.gauss);
    if (!Filter.layer?.isConnected) {
      const layer = (Filter.layer = document.createElementNS(SVG, 'svg'));
      layer.setAttribute('aria-hidden', 'true');
      layer.setAttribute('width', '0');
      layer.setAttribute('height', '0');
      layer.style.position = 'absolute';
      layer.style.pointerEvents = 'none';
      document.body.append(layer);
    }
    Filter.layer.append(this.el);
  }

  /** `w` and `h`: the page's own size. */
  set(m: Smear, w: number, h: number) {
    const drawn = `${m.dx} ${m.dy} ${m.sx} ${m.sy}`;
    if (drawn !== this.drawn) {
      this.drawn = drawn;
      const shift = (o: SVGFEOffsetElement, by: number) => {
        o.setAttribute('dx', String(m.dx * by));
        o.setAttribute('dy', String(m.dy * by));
      };
      this.offsets.forEach((o, i) => shift(o, i ? 1 / 2 ** i : -(1 - 1 / 2 ** HALVINGS) / 2));
      // A streak spreads by 1/√12 of its length.
      this.gauss.setAttribute('stdDeviation', this.large ? `${Math.hypot(m.sx, m.dx / 3.46).toFixed(2)} ${Math.hypot(m.sy, m.dy / 3.46).toFixed(2)}` : `${m.sx} ${m.sy}`);
    }
    const x = Math.ceil(((Math.abs(m.dx) / 2 + 3 * m.sx + SHADOW) / Math.max(1, w)) * 10) / 10;
    const y = Math.ceil(((Math.abs(m.dy) / 2 + 3 * m.sy + SHADOW) / Math.max(1, h)) * 10) / 10;
    const room = `${x} ${y}`;
    if (room === this.room) return;
    this.room = room;
    for (const [k, v] of Object.entries({ x: -x, y: -y, width: 1 + 2 * x, height: 1 + 2 * y })) this.el.setAttribute(k, String(Math.round(v * 10) / 10));
  }

  remove() {
    this.el.remove();
  }
}

/** A page followed: how to find it, and how to put a smear on it. */
interface Followed {
  /** Where it is now, and how far what holds it is scrolled; null when it isn't to be smeared. */
  read(now: number): { at: Place; scrolled: { x: number; y: number }; w: number; h: number } | null;
  draw(filter: string): void;
  /** Followed until then (ms)... */
  until: number;
  /** ...and until then by where it is on screen, its row's or page's scrolling included. */
  gliding: number;
  last: { at: Place; scrolled: { x: number; y: number } } | null;
  filter: Filter | null;
  on: boolean;
}

const followed = new Map<Element | string, Followed>();
/** What else blurs a page (Pile.tsx, the reveal's blur), drawn with its smear. */
const veils = new WeakMap<HTMLElement, string>();
const smears = new WeakMap<HTMLElement, string>();
let raf = 0;
let before = 0;
let check = frameCheck(keptUp);
/** Frames ran long: off until what is moving has come to rest, as a view that is slow to open isn't held against the next. */
let dropped = false;
let flights = 0;

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function write(el: HTMLElement) {
  el.style.filter = [veils.get(el), smears.get(el)].filter(Boolean).join(' ');
}

/** Blurs a page for some other reason than its moving, which its smear goes with. '' takes it off. */
export function veilThumb(el: HTMLElement, filter: string) {
  if ((veils.get(el) ?? '') === filter) return;
  veils.set(el, filter);
  write(el);
}

/** The pages drawn in `root`, itself included: whatever holds a PageSheet, and the bare sheets of the Shelf's piles. Not
 * those lying squarely under others, unless it is one of them that moves. */
function thumbsIn(root: Element): HTMLElement[] {
  const held = [...root.querySelectorAll('.page-sheet-box')].map((box) => box.parentElement!);
  const bare = [...root.querySelectorAll<HTMLElement>('.shelf-sheet')];
  if (root.matches('.shelf-sheet')) bare.push(root as HTMLElement);
  return [...held, ...bare].filter((el) => el === root || !el.classList.contains('buried'));
}

/** While a zoom is on, or Compare's pages fly (pageFlight.ts), the pages that fly in it are its pictures, not these. */
const flying = (el: Element) => {
  const now = document.documentElement.classList;
  return (now.contains('ws-zoom') && el.matches('.vt:not([data-vt-still])')) || (now.contains('page-flight') && el.matches('.against-thumb'));
};

/** How far everything round a page is scrolled. The pages of a row share it, so it is added up once a frame. */
const scrolls = new Map<Element, { x: number; y: number }>();
function scrolledIn(p: Element | null): { x: number; y: number } {
  if (!p) return { x: 0, y: 0 };
  let sum = scrolls.get(p);
  if (!sum) {
    const over = scrolledIn(p.parentElement);
    scrolls.set(p, (sum = { x: over.x + p.scrollLeft, y: over.y + p.scrollTop }));
  }
  return sum;
}

function readThumb(el: HTMLElement): ReturnType<Followed['read']> {
  if (!el.isConnected) return null;
  const b = el.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  if (!w || !h || !b.width) return null;
  const turn = ((parseFloat(getComputedStyle(el).rotate) || 0) * Math.PI) / 180;
  // The box round a turned page is larger than the page.
  const wide = b.width / (Math.abs(Math.cos(turn)) + (h / w) * Math.abs(Math.sin(turn)));
  return { at: { x: b.left + b.width / 2, y: b.top + b.height / 2, w: wide, h: (wide * h) / w, turn, scale: wide / w }, scrolled: scrolledIn(el.parentElement), w, h };
}

/** Where a page is drawn now: its middle, its own size as drawn, and its turn. */
export function placeOf(el: HTMLElement): Place | null {
  const at = readThumb(el)?.at ?? null;
  scrolls.clear();
  return at;
}

const onScreen = (p: Place) =>
  p.x + p.w / 2 > -ROOM && p.x - p.w / 2 < window.innerWidth + ROOM && p.y + p.h / 2 > -ROOM && p.y - p.h / 2 < window.innerHeight + ROOM;

function clear(f: Followed) {
  if (f.on) f.draw('');
  f.on = false;
}

function drop(key: Element | string, f: Followed) {
  clear(f);
  f.filter?.remove();
  followed.delete(key);
}

function frame(now: number) {
  raf = 0;
  const dt = now - before;
  before = now;
  // Everything is read before anything is written, so nothing is laid out twice in a frame.
  if (!dropped && check.frame(dt, [...followed.values()].some((f) => f.on))) {
    dropped = true;
    struggled();
  }
  if (isLite()) {
    dropped = false;
    check = frameCheck(keptUp);
    return clearThumbs();
  }
  const resting = dropped;
  const seen = [...followed].map(([key, f]) => ({ key, f, is: !resting && now < f.until ? f.read(now) : null }));
  scrolls.clear();
  for (const { key, f, is } of seen) {
    if (now >= f.until) {
      drop(key, f);
      continue;
    }
    const was = f.last;
    f.last = is;
    if (!is || !was || resting || dt > PAUSE || !onScreen(is.at)) {
      clear(f);
      continue;
    }
    // Carried by a scroll only the reader is making, it hasn't moved.
    const glides = now < f.gliding;
    const from = glides ? was.at : { ...was.at, x: was.at.x + was.scrolled.x - is.scrolled.x, y: was.at.y + was.scrolled.y - is.scrolled.y };
    const smear = smearOf(from, is.at, dt);
    if (isClear(smear)) {
      clear(f);
      continue;
    }
    f.filter ??= new Filter(is.w * is.h > LARGE);
    f.filter.set(smear, is.w, is.h);
    if (!f.on) f.draw(f.filter.url);
    f.on = true;
  }
  if (!followed.size) {
    // All at rest: the next movement is judged on its own.
    if (dropped) check = frameCheck(keptUp);
    dropped = false;
  }
  run();
}

function run() {
  if (!raf && followed.size) raf = requestAnimationFrame(frame);
}

/**
 * Smears the pages in `what` as they move, for the next `ms`. `glides`: a scroll the app is making moves them too, and
 * counts (the reader's own doesn't).
 */
export function followThumbs(what: Element | HTMLElement[], ms: number, glides = false) {
  if (isLite() || reduced()) return;
  const now = performance.now();
  const until = now + Math.min(MOST, ms);
  for (const el of Array.isArray(what) ? what : thumbsIn(what)) {
    let f = followed.get(el);
    if (!f) {
      f = {
        read: () => (flying(el) ? null : readThumb(el)),
        draw: (filter) => {
          smears.set(el, filter);
          write(el);
        },
        until, gliding: 0, last: null, filter: null, on: false,
      };
      followed.set(el, f);
    }
    f.until = Math.max(f.until, until);
    if (glides) f.gliding = Math.max(f.gliding, until);
  }
  run();
}

/** Every page clear at once: before a view transition takes its pictures of them. */
export function clearThumbs() {
  for (const [key, f] of [...followed]) drop(key, f);
}

/** How far along the Table's row is, as Table.tsx scrolls it while its pages fly: said rather than read off the row, which
 * would lay the page out again each frame. */
const rows = new WeakMap<Element, number>();
export function noteRow(row: Element, left: number) {
  rows.set(row, left);
}

/** How much of its flight a page takes to change from its old picture to its new one, when both are the page. */
const HAND_OVER = 0.3;
/** Looks at the smear this many times over that. */
const STEPS = 6;

/** The page now on screen that a view transition calls `name`. */
const named = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('.vt, .doc-page, .page-slot, .editor-sheet, .against-thumb, .tb-draft')].find((el) => getComputedStyle(el).getPropertyValue('view-transition-name') === name) ?? null;

/** Write's sheet is as tall as the draft: a page's worth of it stands for it. */
const PAGE = 1.5;

/** Where a flight's picture of a page sets off from. */
function setsOff(root: Element, name: string, el: HTMLElement | null): { at: Place } | null {
  const s = getComputedStyle(root, `::view-transition-group(${name})`);
  const w = parseFloat(s.width);
  const h = parseFloat(s.height);
  if (!w || !h) return null;
  const m = new DOMMatrix(s.transform === 'none' ? '' : s.transform);
  const [ox = 0, oy = 0] = s.transformOrigin.split(' ').map(parseFloat);
  const tall = Math.min(h, w * PAGE);
  const mid = m.transformPoint(new DOMPoint(w / 2 - ox, tall / 2 - oy));
  const drawn = Math.hypot(m.a, m.b) || 1;
  return { at: { x: mid.x + ox, y: mid.y + oy, w: w * drawn, h: tall * drawn, turn: Math.atan2(m.b, m.a), scale: (w * drawn) / (el?.offsetWidth || w) } };
}

/** Where it comes to rest: where the page is in the new view. */
function lands(el: HTMLElement): { at: Place; w: number; h: number } | null {
  const is = readThumb(el);
  scrolls.clear();
  if (!is) return null;
  const { at } = is;
  const tall = Math.min(at.h, at.w * PAGE);
  return { ...is, at: { ...at, y: at.y - (at.h - tall) / 2, h: tall } };
}

/**
 * Follows the pages a view transition flies: a zoom's drafts' pages (`d-…`, `--vt`) and, on a phone, the drafts parting
 * from the one picked (`tb-part-…`, zoom.ts); Compare's two (`page-…`, pageFlight.ts). Called once its pictures are up.
 *
 * What flies is two pictures of each page, crossfading. Chromium draws no SVG filter on either, but the new one is live:
 * it shows the smear put on the page itself, where it lies under the flight. The old one can only take a plain
 * blur(), so it hands over early, while the page is still getting going; not on the way to a bare sheet of the Shelf's
 * piles, which has no words to hand over to.
 *
 * Where each goes is known as it sets off, so it is read once and worked out from then on: asking the browser where a
 * transition's pictures are makes it style and lay out the page there and then, which cost more than all the rest. Only
 * the Table's row moves where they land, scrolling as they fly (noteRow).
 */
export function followFlight(t: ViewTransition) {
  if (isLite() || reduced()) return;
  const root = document.documentElement;
  const curve = root.classList.contains('ws-zoom-app') ? appCurve : ease;
  /** Each page's name, how long its pictures take to change over, and when it flies: its wait and its flight. */
  const pictures = new Map<string, { fade: number; delay: number; duration: number }>();
  for (const a of document.getAnimations()) {
    const pseudo = a.effect instanceof KeyframeEffect ? a.effect.pseudoElement : null;
    const [, kind, name] = pseudo?.match(/^::view-transition-(group|old|new)\(((?:d|tb-part|page)-.+)\)$/) ?? [];
    if (!name) continue;
    let p = pictures.get(name);
    if (!p) pictures.set(name, (p = { fade: 0, delay: 0, duration: 0 }));
    const { duration, delay } = a.effect!.getTiming();
    if (kind === 'old') p.fade = Number(duration) || 0;
    if (kind === 'group') Object.assign(p, { delay: Number(delay) || 0, duration: Number(duration) || 0 });
  }
  if (!pictures.size) return;
  const sheet = new CSSStyleSheet();
  const mine: [string, Followed][] = [];
  // Everything is read before anything is written.
  const pages = [...pictures].map(([name, timing]) => {
    const el = named(name);
    return { name, el, ...timing, from: setsOff(root, name, el), to: el && lands(el) };
  });
  const began = performance.now();
  for (const { name, el, fade, delay, duration, from, to } of pages) {
    // (In CSS: a timing given by script is forgotten once the page's picture is drawn again.)
    if (el && fade && !el.matches('.shelf-sheet'))
      sheet.insertRule(`:root::view-transition-old(${name}), :root::view-transition-new(${name}) { animation-duration: ${fade * HAND_OVER}ms !important; animation-fill-mode: both !important; }`);
    // One that is only leaving, or only arriving, goes nowhere.
    if (!el || !from || !to || !duration) continue;
    /** `by`: how far across its landing place has moved since it set off. */
    const at = (t: number, by = 0) => between(from.at, { ...to.at, x: to.at.x + by }, curve(Math.min(1, Math.max(0, (t - delay) / duration))));
    // The old picture's blur, as soft as the streak is long, but every way at once, so half as much. Said all at once, for
    // the browser to play by itself.
    const frame = 1000 / 60;
    const over = fade * HAND_OVER;
    if (over)
      root.animate(
        Array.from({ length: STEPS + 1 }, (_, i) => {
          const t = delay + (over * i) / STEPS;
          const m = smearOf(at(t), at(t + frame), frame);
          return { filter: `blur(${(Math.hypot(m.dx, m.dy) / 7 + Math.max(m.sx, m.sy)).toFixed(1)}px)` };
        }),
        { pseudoElement: `::view-transition-old(${name})`, duration: over, delay },
      );
    const row = el.closest('.tb-row');
    const along = () => (row && rows.get(row)) ?? 0;
    const left = along();
    const f: Followed = {
      read: (now) => ({ at: at(now - began, left - along()), scrolled: { x: 0, y: 0 }, w: to.w, h: to.h }),
      draw(filter) {
        smears.set(el, filter);
        write(el);
      },
      until: began + Math.min(MOST, delay + duration + 50), gliding: 0, last: null, filter: null, on: false,
    };
    // Its own, for a flight begun before the last one's pages were let go.
    const key = `${++flights} ${name}`;
    followed.set(key, f);
    mine.push([key, f]);
  }
  document.adoptedStyleSheets.push(sheet);
  run();
  const done = () => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    for (const [key, f] of mine) if (followed.get(key) === f) drop(key, f);
  };
  void t.finished.then(done, done);
}

const MOVES = new Set(['translate', 'scale', 'rotate', 'transform']);
/** Whether a CSS animation moves what it is on (a fade doesn't, and there is one on nearly everything that comes in). */
const moves = (el: Element, name: string) =>
  el.getAnimations().some((a) => a instanceof CSSAnimation && a.animationName === name && a.effect instanceof KeyframeEffect && a.effect.getKeyframes().some((k) => Object.keys(k).some((prop) => MOVES.has(prop))));

/** Follows pages through every CSS transition and animation that moves them, or something they are in. Once, at the start. */
export function watchThumbs() {
  const begun = (e: Event) => {
    const el = e.target;
    if (isLite() || !(el instanceof Element) || (e instanceof TransitionEvent && !MOVES.has(e.propertyName))) return;
    // On ::before or ::after, it moves no page.
    if ((e as TransitionEvent | AnimationEvent).pseudoElement) return;
    const thumbs = thumbsIn(el);
    if (!thumbs.length || (e instanceof AnimationEvent && !moves(el, e.animationName))) return;
    const left = el.getAnimations().map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0) - Number(a.currentTime ?? 0));
    // A frame more, to see it still.
    followThumbs(thumbs, Math.max(0, ...left) + 50);
  };
  document.addEventListener('transitionstart', begun, true);
  document.addEventListener('animationstart', begun, true);
}
