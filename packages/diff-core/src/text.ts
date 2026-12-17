// Small text helpers the engine's modules share.

/** Curly quotes and apostrophes as straight ones, dashes as hyphens: the same text typed in another program. Each
 * character stays one character, so positions in the text still hold. */
export function evenQuotes(text: string): string {
  return text.replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"').replace(/[‐‑‒–—]/g, '-');
}
