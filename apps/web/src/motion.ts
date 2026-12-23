// The design system's motion tokens (tokens.css), read by what moves things from script, so it and the CSS agree.

/** A CSS time in ms: "560ms", or ".56s" once the build has shortened it. 0 if it is neither. */
export function toMs(value: string): number {
  const v = value.trim();
  return (Number.parseFloat(v) || 0) * (v.endsWith('ms') ? 1 : 1000);
}

/** A token's value. */
export const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** A duration token in ms (0 under reduce-motion). */
export const time = (name: string) => toMs(token(name));
