// Whether this machine is given the costly effects: motion blur, the blurs views and names come and go in, the blur behind
// an overlay. Everything still moves, fades and scales without them. One answer for the whole app, so a machine found too
// slow by one effect isn't put through it again by each of the others:
// - from the start, on a machine without a graphics card to draw them (or with very little of anything);
// - as found out: each effect times its frames (frameCheck.ts), and says when it `struggled` and when it `keptUp`.
// `.lite` on <html> says so to the styles (app.css, "Lite").

/** This many movements struggling, with none keeping up between them, and it is the machine. Not fewer: the first two
 * after opening the app run long on a fast one as well, while the graphics card gets each effect ready. */
const STRIKES = 3;
/** ...for this long (ms), as another program may have been to blame. */
const REST = 5 * 60_000;

let lite = false;
let strikes = 0;

function set(on: boolean) {
  lite = on;
  strikes = 0;
  document.documentElement.classList.toggle('lite', on);
}

/** The costly effects are off. */
export const isLite = () => lite;

/** An effect has been dropped because frames ran long with it on. */
export function struggled() {
  if (lite || ++strikes < STRIKES) return;
  set(true);
  window.setTimeout(() => set(false), REST);
}

/** An effect ran for a good while without trouble: what went before was a busy moment. */
export function keptUp() {
  strikes = 0;
}

/** No graphics card in use: the processor would draw every blur itself. */
function drawnBySoftware(): boolean {
  const gl = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true });
  if (!gl) return true;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /swiftshader|basic render|llvmpipe|software/i.test(name);
}

/** Looks at the machine. Once, at the start. */
export function checkMachine() {
  const cores = navigator.hardwareConcurrency || 8;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  if (cores <= 2 || (cores <= 4 && memory <= 4)) return set(true);
  // Asking for the graphics card takes a moment: not before the first screen is up.
  window.setTimeout(() => drawnBySoftware() && set(true), 200);
}
