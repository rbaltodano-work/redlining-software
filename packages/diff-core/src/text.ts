// Small text helpers the engine's modules share.

/** Curly quotes and apostrophes as straight ones, dashes as hyphens: the same text typed in another program. Each
 * character stays one character, so positions in the text still hold. */
export function evenQuotes(text: string): string {
  return text.replace(/[‘’‚‛′]/g, "'").replace(/[“”„‟″]/g, '"').replace(/[‐‑‒–—]/g, '-');
}

// "2." "2)" "15A." "3.1" "(a)" "(iv)" "b." "Article II." "•": what a clause starts with. In figures alone ("3.1", "2") a
// capital must follow, so "30 days" or "1.5 hours" at the start of a paragraph is no label.
const LABEL =
  /^\s*(?:(?:Article|ARTICLE|Section|SECTION|Clause|CLAUSE|Part|PART|Schedule|SCHEDULE|Exhibit|EXHIBIT)\s+(?:\d+(?:\.\d+)*|[IVXLC]+|[A-Z]|\p{Lu}[\p{L}-]+)(?:[.:]\s+|[^\S\t]*\t\s*)|\d+[A-Za-z]?(?:\.\d+)*(?:[.)]\s+|\t\s*|\s+(?=[\p{Lu}“"]))|\((?:\d{1,3}|[A-Za-z]{1,2}|[ivxl]{1,6}|[IVXL]{1,6})\)\s+|(?:[A-Za-z]|[ivxl]{1,6}|[IVXL]{1,6})[.)]\s+|[•▪◦]\s+)/u;

/** The number, letter or bullet a paragraph starts with, and the space after it; "" for none. */
export function clauseLabel(text: string): string {
  return LABEL.exec(text)?.[0] ?? '';
}
/** A paragraph's text without its number, letter or bullet. */
export const unlabelled = (text: string) => text.slice(clauseLabel(text).length);

/** Words, as a reader counts them: stretches between spaces. */
export function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}
