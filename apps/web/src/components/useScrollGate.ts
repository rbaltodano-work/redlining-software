// A fold that takes a set distance to cross, either way, every time, like the two pages of a watch app (pinned above,
// the rest below). Scrolling down from the first screen, or up past the top of the next section, pushes the page off
// its rest instead of scrolling it (moving both sections), and the other section peeks in; each scroll gives less the
// further it has got. The page holds wherever the push has got for as long as the scrolling goes on, however slowly.
// Scroll far enough in one go (half a screen of wheel or trackpad, a tenth of one for a finger) and it goes
// over: the push becomes real scrolling and the page glides on until the other section is at the top. Stop short and
// a spring puts it back. A scroll from deep in the next section that runs into its top bounces there (a rubber band
// with the same reveal) and stops; crossing back takes a new scroll from that top. Going back lands where the first
// section rests: its foot at the bottom of the scroller (its top, when it fits).
import { useEffect, useRef, type RefObject } from 'react';
import { isLite, keptUp, struggled } from './workspace/effects.ts';
import { frameCheck } from './workspace/frameCheck.ts';

/**
 * The feel:
 * - wheelPass: how much wheel or trackpad scrolling takes it over the fold, as a share of the screen's height.
 * - touchPass: the same for a finger: a swipe a tenth of the screen's height, a flick (owner, 2026-12-18; it was
 *   nearly all of it, 0.9, a long deliberate drag on a phone, then half, 0.5, still more than the owner wanted).
 * - reach: the farthest it could ever be pushed (px); each scroll gives less on the way there.
 * - give: what a pixel of scrolling moves the page at rest; less as the push grows.
 * - hold: ms without scrolling (finger up) before the page lets go and springs back; until then it holds, so a slow
 *   push adds up as surely as a fast one.
 * - glide: ms to glide on to the other section once over, at most: a faster scroll gets there sooner (see glideTo).
 * - coast: going down, a scroll fast enough to carry well past the fold doesn't stop at the next section's top: it
 *   coasts on into it, slowing as a flick does (its speed falls by e every `coast` seconds).
 * - flingMin: the shortest a fast scroll's glide can be (ms).
 * - snapStiffness, snapDamping: the spring that puts it back (from 100px in about 300ms, without bouncing past).
 * - bounceStiffness, bounceDamping, bounceMax: the rubber band when a scroll from deep in the next section runs into
 *   its top: the page carries on past it at the speed it had (bounceMax px a second at most), the next section
 *   blurring and fading away as it goes, and the spring brings it back (about 100px over at 4,000px a second,
 *   back in about half a second).
 */
const GATE = {
  wheelPass: 0.5, touchPass: 0.1, reach: 400, give: 1, hold: 150, glide: 500, snapStiffness: 1200, snapDamping: 0.9,
  bounceStiffness: 250, bounceDamping: 1, bounceMax: 6000, coast: 0.35, flingMin: 160,
} as const;

/** How far out: fully, a part is at this share of its size and blurred this much (px). */
export const VEIL = { scale: 0.75, blur: 24 };
/** What the reveal has the parts it brings in look like just now, as style values ('' where there is nothing to it). */
export interface Look { opacity: string; filter: string; scale: string }
/** Where a part scales about, as its transform-origin: the middle of the screen's foot, the same point for every part. */
export type Aim = (part: HTMLElement) => string;

export function useScrollGate(
  scroller: RefObject<HTMLElement | null>,
  first: RefObject<HTMLElement | null>,
  next: RefObject<HTMLElement | null>,
  onPass: () => void,
  /** Back on the first screen (a glide up has landed): the next section can play its entrance again next time. */
  onReturn?: () => void,
  /** Every frame the reveal changes: how far over to the next section the page is (0 to 1, the push included), and
   * the scroller's scrollTop, where the page rests on the next section (its scrollTop there), and how the parts of it
   * that come in with the reveal look and what they scale about, for one that does so only at times. */
  onReveal?: (p: number, top: number, rest: number, look: Look, aim: Aim) => void,
  /** The parts of the next section that come in with the reveal, where that isn't all of it. They scale as one, about
   * the middle of the screen's foot; a whole section scales about its own transform-origin. */
  veiled?: readonly RefObject<HTMLElement | null>[],
  /** Going over, either way, as it sets off: whether to the next section, and the scrollTop it is gliding to. */
  onTurn?: (down: boolean, to: number) => void,
) {
  const pass = useRef(onPass);
  pass.current = onPass;
  const ret = useRef(onReturn);
  ret.current = onReturn;
  const revealed = useRef(onReveal);
  revealed.current = onReveal;
  const veils = useRef(veiled);
  veils.current = veiled;
  const turned = useRef(onTurn);
  turned.current = onTurn;
  const gliding = useRef(false);
  const glideRef = useRef<((to: number) => void) | null>(null);
  const backRef = useRef<(() => void) | null>(null);
  const landRef = useRef<((past: number) => void) | null>(null);
  const restRef = useRef(0); // where the page rests on the next section

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let x = 0; // px pushed off the rest: positive toward the next section, negative back toward the first
    let v = 0; // px a second
    let queued = 0; // px of a wheel notch not yet taken in (spread over a few frames, so a notch doesn't jump)
    let effort = 0; // px of scrolling in the current push, drained as the page springs back
    let pushedAt = 0; // when the last scroll pushed the page
    let frame = 0;
    let bouncing = false; // the page is in a rubber band (bounce), not being pushed
    let then = 0; // the last spring frame (0: none yet)
    let touchY = 0;

    // Where the page rests on either side of the fold, kept from the last layout (ResizeObserver) rather than read
    // every frame, which after the frame's style writes would force the browser to restyle mid-frame: `a`, the first
    // screen's foot at the bottom (its top, when it fits); `b`, the next section's top at the top.
    let a = 0;
    let b = 0;
    let width = 0; // the scroller's own size
    let height = 0;
    const measure = () => {
      width = el.clientWidth;
      height = el.clientHeight;
      places.clear();
      const f = first.current;
      a = Math.max(0, (f ? f.offsetTop + f.offsetHeight : 0) - el.clientHeight);
      // Less the section's scroll-margin-top, so it can rest a little way down (clear of anything floating above).
      const n = next.current;
      b = n ? Math.max(a, n.offsetTop - (parseFloat(getComputedStyle(n).scrollMarginTop) || 0)) : 0;
    };
    // Where each part that scales lies in the scroller, without its transforms. Read once as the reveal sets off, not
    // every frame, and not from deep in the next section, where a sticky part is further down than it will be.
    const places = new Map<HTMLElement, { x: number; y: number }>();
    const placeOf = (part: HTMLElement) => {
      let at = places.get(part);
      if (!at) {
        at = { x: 0, y: 0 };
        for (let p: Element | null = part; p instanceof HTMLElement && p !== el; p = p.offsetParent) {
          at.x += p.offsetLeft;
          at.y += p.offsetTop;
        }
        places.set(part, at);
      }
      return at;
    };
    measure();
    const sizes = new ResizeObserver(() => {
      measure();
      restRef.current = b;
      reveal(el.scrollTop);
    });
    for (const part of [el, first.current, next.current]) if (part) sizes.observe(part);
    restRef.current = b;
    const above = () => a;
    const below = () => b;

    // Styles are written only when they change: an unchanged write still costs the browser a restyle.
    const written = new WeakMap<HTMLElement, Record<string, string>>();
    const put = (part: HTMLElement, prop: 'translate' | 'scale' | 'opacity' | 'filter' | 'transformOrigin', value: string) => {
      let w = written.get(part);
      if (!w) written.set(part, (w = {}));
      if (w[prop] === value) return;
      w[prop] = value;
      part.style[prop] = value;
    };

    /** What the reveal fades: the next section, or the parts of it named. */
    const fading = () => (veils.current ?? [next]).flatMap((part) => part.current ?? []);

    // The blur is the one costly part of the reveal. If the machine can't keep up with it (frames keep running long
    // while it's on), it's dropped until the page is next at rest: fade and scale alone are cheap on any machine. A
    // machine known to be slow (effects.ts) never has it.
    let blurOn = !isLite();
    let best = Infinity; // the shortest frame seen: the display's own pace
    let lastFrame = 0;
    let blurring = false;
    let check = frameCheck(keptUp);
    /** Called once per animation frame; `fresh` when the frame starts a run (no frame before it to time against). */
    const timeFrame = (now: number, fresh: boolean) => {
      const dt = now - lastFrame;
      lastFrame = now;
      if (fresh && blurOn === isLite()) {
        blurOn = !blurOn;
        check = frameCheck(keptUp);
      }
      if (fresh || !blurOn || dt <= 0) return;
      best = Math.min(best, Math.max(4, dt));
      if (!isLite() && !check.frame(dt, blurring)) return;
      blurOn = false;
      if (!isLite()) struggled();
      for (const part of fading()) put(part, 'filter', '');
    };

    // The next section comes in with the scrolling: faded out, blurred 24px and at 75% while the first screen is up,
    // clear and full size once it's at the top, in between along the way (the stretch counts, so it starts to show
    // as the page is pushed). Front-loaded from whichever side the page is leaving, so a modest push shows plenty: on
    // the way down it's about half in early; pushed back up from the next section's top it's about half out as early
    // (blurring, fading and shrinking away, rather than just sliding). The side changes only where the page rests,
    // at either end, where both curves meet, so nothing jumps mid-way. Set on the section itself, not through a custom property, to restyle only it. Fully
    // out, it stays at full size and just visible to the browser (0.002, too faint to see), so its layer is drawn
    // ahead at full resolution and the first frame of a push has nothing new to paint.
    let leaving: 'first' | 'next' = 'first';
    const reveal = (top: number) => {
      if (!next.current) return;
      const along = b > a ? Math.min(1, Math.max(0, (top + x - a) / (b - a))) : 1;
      if (top >= b - 1) leaving = 'next';
      else if (top <= a + 1) leaving = 'first';
      const p = leaving === 'first' ? 1 - (1 - along) ** 3 : along ** 3;
      blurring = blurOn && p > 0 && p < 1;
      const look: Look = {
        opacity: p === 1 ? '' : String(Math.max(0.002, Math.round(p * 1000) / 1000)),
        filter: p === 1 || !blurOn ? '' : `blur(${Math.round((1 - p) * VEIL.blur * 10) / 10}px)`,
        scale: p === 1 || p === 0 ? '' : String(Math.round((VEIL.scale + (1 - VEIL.scale) * p) * 10000) / 10000),
      };
      // The parts are separate elements, so each is given the same point on the screen to scale about: they shrink
      // toward it together, as one page would, rather than each into its own corner. It stays put as the page moves.
      if (look.scale === '') places.clear();
      const aim: Aim = (part) => {
        const at = placeOf(part);
        return `${Math.round((width / 2 - at.x) * 10) / 10}px ${Math.round((height + top + x - at.y) * 10) / 10}px`;
      };
      const parts = fading();
      const origins = veils.current && look.scale !== '' ? parts.map(aim) : null;
      parts.forEach((part, i) => {
        if (origins) put(part, 'transformOrigin', origins[i]!);
        put(part, 'opacity', look.opacity);
        put(part, 'filter', look.filter);
        put(part, 'scale', look.scale);
      });
      revealed.current?.(along, top, b, look, aim);
    };

    // Moves the two sections themselves (not a custom property on the scroller, which would restyle everything in it).
    // Reads first, then writes, so nothing is laid out twice in a frame.
    const show = () => {
      const top = el.scrollTop;
      const t = x === 0 ? '' : `0 ${-Math.round(x * 100) / 100}px`;
      for (const part of [first.current, next.current]) if (part) put(part, 'translate', t);
      reveal(top);
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      then = 0;
    };
    // The spring, every frame while the page is off its rest. Stepped exactly (not by small increments), so it moves
    // the same at 30, 60 or 144 frames a second and can't jitter when frames run long.
    const tick = (now: number) => {
      const fresh = then === 0;
      // The first frame has nothing to time against: assume the display's pace.
      const dt = fresh ? Math.min(best, 1000 / 60) / 1000 : Math.min(0.05, Math.max(0, (now - then) / 1000));
      then = now;
      timeFrame(now, fresh);
      // A wheel notch comes in over about 50ms instead of all at once.
      if (queued) {
        const part = Math.abs(queued) < 0.5 ? queued : queued * (1 - Math.exp(-dt / 0.05));
        queued -= part;
        move(part);
      }
      // Held where it is while the scrolling goes on (or the finger is down); sprung back once it stops. A bounce is
      // never held: it runs free on its own spring.
      const held = !bouncing && (touching || now - pushedAt < GATE.hold);
      if (held) v = 0;
      else {
        const was = x;
        [x, v] = bouncing
          ? spring(x, v, GATE.bounceStiffness, GATE.bounceDamping, dt)
          : spring(x, v, GATE.snapStiffness, GATE.snapDamping, dt);
        if (was !== 0) effort *= Math.max(0, x / was);
      }
      if (!queued && !held && Math.abs(x) < 0.3 && Math.abs(v) < 3) {
        bouncing = false;
        x = v = effort = 0;
        frame = 0;
        then = 0;
        show();
        return;
      }
      show();
      frame = requestAnimationFrame(tick);
    };
    // A scroll from deep in the next section has run into its top at `speed` px a second: the page carries on past it
    // and springs back, the rubber band, with the next section blurring and fading as it goes (the reveal).
    const bounce = (speed: number) => {
      if (!isFinite(speed) || speed === 0 || slow() === 0) return; // none under reduce-motion
      bouncing = true;
      queued = effort = 0;
      v = Math.max(-GATE.bounceMax, Math.min(GATE.bounceMax, speed));
      run();
    };
    const run = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    let cancelGlide: (() => void) | null = null;
    let coasting = false; // the glide is a coast on into the next section: a new swipe or touch stops it, as a flick
    const glide = (to: number, speed = 0, coast = false) => {
      gliding.current = true;
      cancelGlide?.();
      turned.current?.(to >= below(), to);
      let coasts = false;
      cancelGlide = glideTo(el, to, speed, coast, (c) => (coasts = coasting = c), (top, now, fresh) => {
        timeFrame(now, fresh);
        reveal(top);
      }, () => {
        gliding.current = false;
        cancelGlide = null;
        if (coasts) coasting = false;
        // A swipe started during the glide was held back while it ran; from here on it counts as starting where the
        // page has landed, so it can push on (back over, or on down) without a second swipe.
        if (lateStart) {
          lateStart = false;
          startTop = el.scrollTop;
          crossed = false;
        }
        if (to < below()) ret.current?.();
      });
    };

    // Over the top: the push becomes scrolling, and the page glides on to the other section at the speed of the
    // scrolling that took it over (the scrolling's own, not the page's, which the push has held back), coasting on
    // into the next section if that's fast enough.
    const over = () => {
      const down = x > 0 || (x === 0 && queued > 0);
      const carry = performance.now() - inputAt < 100 ? inputSpeed : 0;
      stop();
      el.scrollTop += x;
      x = v = effort = queued = 0;
      show();
      crossed = true; // the rest of this scroll is the glide's to play out
      if (down) pass.current();
      glide(down ? below() : above(), carry, down);
    };
    // A coast stopped short by a new swipe or touch: the page stays where it has got, as a flick's would.
    const stopCoast = () => {
      // Only once it's into the next section: stopped short, it would be left between the two.
      if (!coasting || el.scrollTop < below()) return;
      cancelGlide?.();
      cancelGlide = null;
      coasting = gliding.current = false;
      lateStart = false;
      startTop = el.scrollTop;
      crossed = false;
      prevTop = el.scrollTop;
    };

    // Moves the page by a scroll of `dy` against the spring: less the further it has got.
    const move = (dy: number) => {
      const along = Math.sign(x) === Math.sign(dy) ? Math.abs(x) : 0;
      x += dy * GATE.give * Math.max(0, 1 - along / GATE.reach) ** 2;
    };
    // A scroll pushing against the spring; turning the other way starts afresh from wherever the page is. A big
    // step (a wheel notch) is queued to come in over a few frames; a trackpad's or finger's small steps go straight
    // in. The page is drawn on the next frame, once, however many scroll events came in before it.
    const push = (dy: number, notch: boolean, touch = false, momentum = false) => {
      bouncing = false;
      const lead = x + queued;
      if (lead === 0 || Math.sign(lead) !== Math.sign(dy)) effort = 0; // a push the other way starts afresh
      if (Math.sign(queued) !== Math.sign(dy)) queued = 0;
      if (notch) queued += dy;
      else move(dy);
      effort += Math.abs(dy);
      // Only the scrolling itself holds the page; a trackpad's momentum pushes against the spring, so when the
      // fingers lift the page starts back at once instead of waiting out the momentum's long tail.
      if (!momentum) pushedAt = performance.now();
      if (effort >= el.clientHeight * (touch ? GATE.touchPass : GATE.wheelPass)) return over();
      run();
    };

    // The two sections are like two pages with the fold between. A scroll (one wheel or trackpad gesture, momentum
    // included, or one touch) can push through the fold only if it started resting against it: on the first screen,
    // or at the very top of the next section. A scroll from deeper in the next section stops at its top, however
    // hard, and the rest of it is let go; so is the rest of a scroll that has just crossed.
    const PAUSE = 120; // ms without wheel events that ends a gesture
    let lastWheel = -Infinity; // when the last wheel event was made (its timeStamp)
    let wheelish = false; // the current gesture is a mouse wheel's (notches), not a trackpad's
    const SPENT_PAUSE = 300; // ms
    // A trackpad's momentum runs on for a second or more after the fingers lift, in steps that only ever shrink, and
    // a new swipe started during it comes in with no pause between. So a step much bigger than the one before, after
    // a run of shrinking ones, or a step the other way, is a new gesture too (moving the pointer, which cancels the
    // momentum, isn't needed first).
    let lastStep = 0; // the last wheel step (px, signed)
    let level = 0; // the recent steps' size (px), smoothed, so one step doubled up by a slow frame isn't a new swipe
    let shrinking = 0; // how many steps in a row have been no bigger than the recent ones: momentum, from 3 on
    let tail = false; // in a momentum tail (until the next gesture starts)
    let coastLevel = 0; // the momentum's step size: a step well over it is a new swipe
    let wheelSpeed = 0; // px a second
    let inputSpeed = 0; // the scrolling's own speed (wheel, trackpad or finger), px a second, + down
    let inputAt = 0;
    let touchAt = 0;
    let touching = false;
    let lastGesture = -Infinity; // the latest wheel event, touch, or scrolling that carried on from one
    let startTop = 0; // where the current gesture started
    let crossed = false; // the current gesture has already taken the page over the fold

    let lateStart = false; // the current gesture started during a glide (not the one that set it off)
    const begin = () => {
      startTop = el.scrollTop;
      crossed = gliding.current;
      lateStart = gliding.current;
    };
    const fromFirst = () => !crossed && startTop <= above() + 1;
    const fromTopOfNext = () => !crossed && Math.abs(startTop - below()) <= 1;

    /** Takes a scroll of `dy` px if it reaches the fold (and returns true); otherwise leaves it to the browser. */
    const take = (dy: number, notch: boolean, touch = false, momentum = false, speed = 0): boolean => {
      const top = el.scrollTop;
      if (b <= a) return false; // nothing to cross
      if (dy > 0 && top < b - 1 && top + dy > a) {
        if (fromFirst()) {
          if (top < a) el.scrollTop = a;
          push(top + dy - Math.max(top, a), notch, touch, momentum);
        }
        return true;
      }
      if (dy < 0 && top > a + 1 && top + dy < b) {
        if (fromTopOfNext() && top <= b + 1) push(dy, notch, touch, momentum);
        else {
          // Run into the top of the next section from deeper: the rubber band, and the rest of the scroll let go.
          el.scrollTop = b;
          if (top > b + 1) {
            crossed = true;
            bounce(speed);
          }
        }
        return true;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      // Shift turns the wheel sideways, but Windows browsers still report it in deltaY: it isn't the fold's to take.
      // (Taking it pushed at the fold and cancelled the drafts row's scroll to the right; to the left went through
      // only because there is nothing above the first screen to push at.)
      if (e.shiftKey) return;
      const now = performance.now();
      // Gaps are timed by when the input was made (the event's timeStamp), not when it's handled: a busy frame (the
      // details coming in at the crossing) holds events back and would otherwise look like a pause between swipes.
      const at = e.timeStamp || now;
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * el.clientHeight : e.deltaY;
      const size = Math.abs(dy);
      const gap = at - lastWheel;
      const turned = dy !== 0 && lastStep !== 0 && Math.sign(dy) !== Math.sign(lastStep);
      // A new swipe ramps up over a few steps: measured against the momentum's own size, not the steps just before,
      // so the ramp's first, smaller steps don't hide it.
      const outgrew = tail && size > coastLevel * 2 + 3;
      // A trackpad's steps come every frame (8-16ms), so a 50ms gap is the fingers landing for a new swipe; a mouse
      // wheel's notches come further apart, so they get the longer pause. While the rest of a flick that went over
      // (or ran into the top) is being let go, a pause alone isn't enough (momentum can stutter): only a long one.
      const spent = crossed;
      const fresh = turned || outgrew || gap >= (wheelish ? PAUSE : spent ? SPENT_PAUSE : 50);
      if (fresh) {
        if (coasting) stopCoast();
        begin();
        tail = false;
        // Mouse wheel or trackpad, told once per gesture by how it starts: a wheel's first step is a big whole one (or
        // in lines or pages); a trackpad's ramps up from small ones, so its big steps later on aren't notches.
        wheelish = e.deltaMode !== 0 || (size >= 40 && Number.isInteger(dy));
      }
      const notchy = wheelish;
      shrinking = fresh ? 0 : size <= level * 1.25 + 1 ? shrinking + 1 : 0;
      level = fresh ? size : level * 0.5 + size * 0.5;
      if (shrinking >= 3 && !notchy) {
        tail = true;
        coastLevel = level;
      }
      const step = (dy / Math.max(8, gap < 50 ? gap : 16)) * 1000; // px a second
      wheelSpeed = gap < 50 ? wheelSpeed * 0.5 + step * 0.5 : step;
      if (dy !== 0) lastStep = dy;
      // A mouse wheel has no momentum to carry over the fold.
      inputSpeed = notchy ? 0 : wheelSpeed;
      inputAt = now;
      lastWheel = at;
      lastGesture = now;
      if (gliding.current) {
        crossed = true; // this gesture started the glide, or arrived during it: let the rest of it go
        return e.preventDefault();
      }
      // The rest of a scroll that took the page over (its momentum: the glide or coast has played it out already),
      // or that ran into the next section's top, is let go.
      if (crossed) return e.preventDefault();
      if (dy !== 0 && take(dy, notchy, false, !notchy && shrinking >= 3, wheelSpeed)) e.preventDefault();
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]!.clientY;
      touchAt = performance.now();
      touching = true;
      lastGesture = performance.now();
      if (coasting) stopCoast();
      begin();
    };
    const onTouchEnd = () => {
      touching = false;
      lastGesture = performance.now();
      pushedAt = lastGesture - GATE.hold; // the finger's up: let go at once and spring back
      if (x || queued) run();
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]!.clientY;
      const dy = touchY - y;
      touchY = y;
      const now = performance.now();
      const step = (dy / Math.max(8, now - touchAt)) * 1000;
      inputSpeed = now - touchAt < 50 ? inputSpeed * 0.5 + step * 0.5 : step;
      inputAt = touchAt = now;
      if (gliding.current) {
        crossed = true;
        return e.preventDefault();
      }
      if (dy !== 0 && take(dy, false, true)) e.preventDefault();
    };

    // Scrolling the browser does itself. A trackpad flick that wasn't held from its first event (one started deep in
    // the next section) can't be held at all after that, so it scrolls natively, momentum and all; it, and a touch's
    // momentum, only ever stop at the top of the next section. Keys and the scroll bar keep to the pages too: leaving
    // the first screen, or going up from the top of the next section, turns the page; from deeper, they stop at its top.
    let prevTop = el.scrollTop;
    let prevAt = 0;
    const onScroll = () => {
      const now = performance.now();
      const top = el.scrollTop;
      const dt = now - prevAt;
      const scrollSpeed = dt > 0 && dt < 100 ? ((top - prevTop) / Math.max(8, dt)) * 1000 : 0;
      prevAt = now;
      const gesture = touching || now - lastGesture < PAUSE;
      if (gesture) lastGesture = now; // momentum carries the gesture on
      if (!gliding.current && b > a) {
        const turn = (to: number) => {
          if (to > a) pass.current();
          glide(to);
        };
        if (gesture) {
          if (prevTop >= b - 1 && top < b - 1) {
            el.scrollTop = b;
            // Ran into the top from deeper (a flick the browser scrolls itself): the same rubber band.
            if (prevTop > b + 1 && !bouncing) bounce(scrollSpeed);
          }
        } else if (prevTop <= a + 1 && top > a + 1 && top < b - 1) turn(b);
        else if (prevTop >= b - 1 && top < b - 1) {
          if (prevTop <= b + 1) turn(a);
          else el.scrollTop = b;
        }
      }
      prevTop = el.scrollTop;
      if (!gliding.current) reveal(prevTop); // a glide sets the reveal in the same frame it scrolls
    };

    reveal(el.scrollTop);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    el.addEventListener('scroll', onScroll, { passive: true });
    glideRef.current = (to) => glide(to);
    backRef.current = () => glide(a);
    landRef.current = (past) => {
      measure();
      restRef.current = b;
      el.scrollTo({ top: b + past, behavior: 'instant' });
      // The scroll event still to come finds it already there, and doesn't take it for a turn of the page.
      prevTop = el.scrollTop;
      reveal(prevTop);
    };
    return () => {
      stop();
      sizes.disconnect();
      glideRef.current = backRef.current = landRef.current = null;
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [scroller, first, next]);

  return {
    /** Pass the fold now (the arrow, the lower dot): glide down to the next section. */
    pass: () => {
      if (!next.current || gliding.current) return;
      pass.current();
      glideRef.current?.(restRef.current);
    },
    /** Back to the first screen now (the upper dot), from anywhere in the next section. */
    back: () => {
      if (!gliding.current) backRef.current?.();
    },
    /** On the next section at once, `past` px down from its top: come back to as it was left, with nothing gliding. */
    land: (past: number) => landRef.current?.(past),
  };
}

/** `--t-slow`, read once (reading it mid-scroll would make the browser restyle the page there and then) and again
 * whenever the reduce-motion setting changes. */
let slowMs: number | null = null;
function slow(): number {
  if (slowMs === null) {
    slowMs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t-slow')) || 0;
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => (slowMs = null), { once: true });
  }
  return slowMs;
}

/**
 * Scrolls `el` to `target`, starting at `speed` px a second (the scrolling that set it off) so there's no stall where
 * the push hands over; a faster scroll gets there sooner. Three ways, by that speed:
 * - fast enough, going down (`coast`), to carry well past the target: it coasts on through, slowing as a flick does
 *   (falling by e every GATE.coast seconds), and stops wherever that takes it (at the foot, at most);
 * - fast enough to get there within GATE.glide even slowing steadily all the way: it does, over 2 × distance / speed
 *   (GATE.flingMin at least), so it leaves at the scrolling's speed and slows to a stop at the target;
 * - otherwise over GATE.glide on the system's curve, the speed added in.
 * At once when motion is reduced. `frame` runs in the same frame as each step, after the scroll is set. Returns a
 * function that stops it where it is (without `done`).
 */
function glideTo(
  el: HTMLElement,
  target: number,
  speed: number,
  coast: boolean,
  onMode: (coasting: boolean) => void,
  frame: (top: number, now: number, fresh: boolean) => void,
  done: () => void,
): () => void {
  const from = el.scrollTop;
  const span = target - from;
  const dir = Math.sign(span);
  const dist = Math.abs(span);
  const v0 = Math.sign(speed) === dir ? Math.abs(speed) : 0;
  const reduced = slow() === 0;
  const ms = reduced ? 0 : GATE.glide || slow();
  const tau = GATE.coast;
  // Where a position is along the way at `t` ms, and whether it has got there.
  let at: (t: number) => [number, boolean];
  const coasts = !reduced && coast && dir > 0 && v0 * tau > dist * 1.15;
  if (coasts) {
    const foot = el.scrollHeight - el.clientHeight;
    const end = tau * Math.log(v0 / 20) * 1000; // down to 20px a second: stopped
    at = (t) => {
      const pos = Math.min(foot, from + v0 * tau * (1 - Math.exp(-t / 1000 / tau)));
      return [pos, t >= end || pos >= foot];
    };
    onMode(true);
  } else if (!reduced && v0 > 0 && (2 * dist / v0) * 1000 <= ms) {
    const T = Math.max(GATE.flingMin, (2 * dist / v0) * 1000);
    at = (t) => {
      const u = Math.min(1, t / T);
      return [from + span * (1 - (1 - u) ** 2), u === 1];
    };
    onMode(false);
  } else {
    // Sooner the faster the scrolling was (down to 60% of GATE.glide).
    const len = ms === 0 ? 0 : Math.max(ms * 0.6, ms - v0 * 0.05);
    const s = len / 1000;
    // Only speed toward the target carries over, and never so much that the page would run past it.
    const carry = dir * Math.min(v0 * s, dist * 0.4);
    at = (t) => {
      const u = len === 0 ? 1 : Math.min(1, t / len);
      return [from + span * ease(u) + carry * u * (1 - u) ** 2, u === 1];
    };
    onMode(false);
  }
  let start = 0;
  let raf = 0;
  const step = (now: number) => {
    const fresh = start === 0;
    // Timed from the first frame it draws, so a slow first frame doesn't eat into the glide.
    if (fresh) start = now - 1000 / 60;
    let [pos, landed] = at(now - start);
    // A curve's tail creeps the last pixel for a while: once within it, it has landed.
    if (!coasts) {
      if (Math.abs(target - pos) < 1) landed = true;
      if (landed) pos = target;
      pos = span > 0 ? Math.min(target, pos) : Math.max(target, pos);
    }
    el.scrollTop = pos;
    frame(el.scrollTop, now, fresh);
    if (!landed) raf = requestAnimationFrame(step);
    else done();
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/** One step of `dt` seconds of a damped spring (stiffness `k`, damping ratio `z`), solved exactly. */
export function spring(x: number, v: number, k: number, z: number, dt: number): [number, number] {
  if (dt <= 0) return [x, v];
  const w = Math.sqrt(k);
  if (z < 1) {
    const wd = w * Math.sqrt(1 - z * z);
    const e = Math.exp(-z * w * dt);
    const [c, s] = [Math.cos(wd * dt), Math.sin(wd * dt)];
    const B = (v + z * w * x) / wd;
    return [e * (x * c + B * s), e * (v * c - ((z * w * v + w * w * x) / wd) * s)];
  }
  if (z === 1) {
    const e = Math.exp(-w * dt);
    const B = v + w * x;
    return [(x + B * dt) * e, (B - w * (x + B * dt)) * e];
  }
  const r = w * Math.sqrt(z * z - 1);
  const [r1, r2] = [-z * w + r, -z * w - r];
  const c1 = (v - r2 * x) / (r1 - r2);
  const c2 = x - c1;
  const [e1, e2] = [Math.exp(r1 * dt), Math.exp(r2 * dt)];
  return [c1 * e1 + c2 * e2, c1 * r1 * e1 + c2 * r2 * e2];
}

/** The system's curve, cubic-bezier(0.55, 0, 0.17, 1) (`--ease`), as a function of time from 0 to 1. */
export function ease(t: number): number {
  const [x1, y1, x2, y2] = [0.55, 0, 0.17, 1];
  const at = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (at(x1, x2, mid) < t) lo = mid;
    else hi = mid;
  }
  return at(y1, y2, (lo + hi) / 2);
}
