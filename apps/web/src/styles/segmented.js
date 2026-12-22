// Company design system: the chosen segment's rounded rectangle slides to the next one chosen (DESIGN.md §4
// "Segmented control", components.css .segmented).
// Load once per page, for example `import "./segmented.js"` or <script type="module" src="segmented.js">.
// Every .segmented on the page gets it, also ones added later; nothing to add to the markup. The chosen segment is the
// one with .on, aria-checked="true" or aria-pressed="true", or the label holding the checked radio.
//
// The rectangle (.segment-thumb) is one element per control. It always sits at the chosen segment as that is laid out
// now, so it never trails behind a resize; a new choice plays it from where it was seen last to there.

const CHOSEN = ["> .on", '> [aria-checked="true"]', '> [aria-pressed="true"]', "> label:has(input:checked)"]
  .map((s) => `:scope ${s}`)
  .join(", ");

const controls = new WeakMap(); // .segmented → { thumb, chosen, sizes, slides }

/** A duration token in ms ("380ms", or "0.38s" once a build has minified it). */
function ms(value) {
  const n = parseFloat(value) || 0;
  return /[\d.]s$/.test(value.trim()) ? n * 1000 : n;
}

function place(track) {
  const c = controls.get(track);
  if (c.thumb.parentElement !== track) track.append(c.thumb);
  const chosen = track.querySelector(CHOSEN);
  if (!chosen || !chosen.offsetWidth) {
    // Nothing chosen, or not on screen: the next one appears in its place rather than sliding there.
    c.thumb.hidden = true;
    c.chosen = null;
    return;
  }
  const from = c.chosen && c.chosen !== chosen ? c.thumb.getBoundingClientRect() : null;
  if (from) c.slides.forEach((a) => a.cancel());
  c.chosen = chosen;
  c.thumb.hidden = false;
  const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = chosen;
  Object.assign(c.thumb.style, {
    left: `${x}px`,
    top: `${y}px`,
    right: `${track.clientWidth - x - w}px`,
    bottom: `${track.clientHeight - y - h}px`,
  });
  if (from?.width) slide(c, from);
}

function slide(c, from) {
  const root = getComputedStyle(document.documentElement);
  const duration = ms(root.getPropertyValue("--t-move")); // 0 under reduce-motion (tokens.css)
  if (!duration) return;
  const to = c.thumb.getBoundingClientRect();
  const timing = { duration, easing: root.getPropertyValue("--ease").trim() || "ease" };
  // `translate` alone when the segments are equally wide, so it stays smooth while the page is busy with the choice.
  c.slides = [c.thumb.animate({ translate: [`${from.left - to.left}px ${from.top - to.top}px`, "0px 0px"] }, timing)];
  const wider = from.width - to.width;
  if (Math.abs(wider) > 0.5) c.slides.push(c.thumb.animate({ marginRight: [`${-wider}px`, "0px"] }, timing));
}

function adopt(track) {
  if (controls.has(track)) return;
  const thumb = document.createElement("span");
  thumb.className = "segment-thumb";
  thumb.setAttribute("aria-hidden", "true");
  const sizes = new ResizeObserver(() => place(track));
  controls.set(track, { thumb, chosen: null, sizes, slides: [] });
  const watch = () => {
    sizes.observe(track);
    for (const segment of track.children) if (segment !== thumb) sizes.observe(segment);
  };
  // Runs before the next paint, so the old place is never drawn under the new choice.
  new MutationObserver((records) => {
    if (records.some((r) => r.type === "childList" && r.target === track)) watch();
    place(track);
  }).observe(track, { subtree: true, childList: true, attributeFilter: ["class", "aria-checked", "aria-pressed"] });
  track.addEventListener("change", () => place(track)); // radio inputs change no attribute
  place(track);
  watch();
}

const adoptIn = (root) => {
  if (root.classList.contains("segmented")) adopt(root);
  for (const track of root.getElementsByClassName("segmented")) adopt(track);
};

adoptIn(document.documentElement);
new MutationObserver((records) => {
  for (const r of records) for (const node of r.addedNodes) if (node instanceof Element) adoptIn(node);
}).observe(document.documentElement, { childList: true, subtree: true });
