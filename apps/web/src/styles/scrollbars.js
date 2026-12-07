// Company design system: scrollbars show only while an element scrolls (DESIGN.md "Scrollbars", tokens.css).
// Load once per page, for example `import "./scrollbars.js"` or <script type="module" src="scrollbars.js">.
// Any scroll, anywhere, gives the scrolling element .is-scrolling; 3s after its last scroll event its thumb fades
// out and the class comes off.

const IDLE_MS = 3000;
const FADE_MS = 480;
const EASE = "cubic-bezier(0.83, 0, 0.45, 1)"; // the exit curve

const idleTimers = new WeakMap();
const fades = new WeakMap();
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function hide(el) {
  idleTimers.delete(el);
  if (reducedMotion.matches || typeof el.animate !== "function") {
    el.classList.remove("is-scrolling");
    return;
  }
  // Animating the registered custom property, not a CSS transition, so no element's own `transition` is replaced.
  const fade = el.animate(
    [{ "--scrollbar-opacity": "100%" }, { "--scrollbar-opacity": "0%" }],
    { duration: FADE_MS, easing: EASE },
  );
  fades.set(el, fade);
  fade.onfinish = () => {
    fades.delete(el);
    el.classList.remove("is-scrolling");
  };
}

function onScroll(event) {
  const target = event.target;
  const el = target instanceof Element ? target : target === document ? document.documentElement : null;
  if (!el) return;
  fades.get(el)?.cancel();
  fades.delete(el);
  el.classList.add("is-scrolling");
  const timer = idleTimers.get(el);
  if (timer !== undefined) clearTimeout(timer);
  idleTimers.set(el, window.setTimeout(() => hide(el), IDLE_MS));
}

// Scroll events do not bubble, but a capturing listener on the document sees every element's.
document.addEventListener("scroll", onScroll, { capture: true, passive: true });
