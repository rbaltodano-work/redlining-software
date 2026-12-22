// The words of a draft as they stand on its pages: from characters of a paragraph to a stretch of the page, and from
// what is selected on the page back to the characters. For comments (Comments.tsx), which lie on characters of the
// draft's text. Compare's pages also show words that are no longer in the draft; those are passed over.

/** A place in the draft: a paragraph, and how many of its characters come before. */
export interface Spot {
  paragraph: number;
  at: number;
}
export interface Stretch {
  from: Spot;
  to: Spot;
}
/** An element that holds a paragraph's words. One broken over two pages is drawn on both, so it has two. */
export interface Unit {
  paragraph: number;
  el: Element;
}

const textIn = (el: Node) =>
  document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (n) =>
    n.nodeType === Node.TEXT_NODE ? NodeFilter.FILTER_ACCEPT : (n as Element).matches('del, [data-gone]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP,
  );

/** Characters [start, end) of an element's words, across however many text nodes hold them. */
export function rangeIn(el: Node, start: number, end: number): Range | null {
  const range = document.createRange();
  const walker = textIn(el);
  let at = 0;
  let begun = false;
  let last: Text | null = null;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const next = at + n.data.length;
    // From the node its first character is in, not the end of the one before.
    if (!begun && (start < next || (start === end && start === next))) {
      range.setStart(n, start - at);
      begun = true;
    }
    if (begun && end <= next) {
      range.setEnd(n, end - at);
      return range;
    }
    at = next;
    last = n;
  }
  if (!last) return null;
  if (!begun) range.setStart(last, last.data.length);
  range.setEnd(last, last.data.length);
  return range;
}

/** How many of an element's characters come before a point in it. */
export function offsetIn(el: Node, node: Node, offset: number): number {
  const point = document.createRange();
  point.setStart(node, offset);
  const walker = textIn(el);
  let at = 0;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    if (n === node) return at + offset;
    if (point.comparePoint(n, 0) >= 0) return at;
    at += n.data.length;
  }
  return at;
}

export function lengthOf(el: Node): number {
  const walker = textIn(el);
  let at = 0;
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) at += n.data.length;
  return at;
}

/** The characters of the draft a range on the page covers, or null when it covers none. */
export function stretchOf(range: Range, units: Unit[]): Stretch | null {
  const hit = units.filter((u) => range.intersectsNode(u.el));
  const startOf = (u: Unit) => (u.el.contains(range.startContainer) ? offsetIn(u.el, range.startContainer, range.startOffset) : 0);
  const endOf = (u: Unit) => (u.el.contains(range.endContainer) ? offsetIn(u.el, range.endContainer, range.endOffset) : lengthOf(u.el));
  // A paragraph it only touches the edge of is left out: three clicks select up to the start of the next one.
  while (hit.length && startOf(hit[0]!) >= endOf(hit[0]!)) hit.shift();
  while (hit.length && endOf(hit.at(-1)!) <= startOf(hit.at(-1)!)) hit.pop();
  const first = hit[0];
  const last = hit.at(-1);
  if (!first || !last) return null;
  const from = { paragraph: first.paragraph, at: startOf(first) };
  const to = { paragraph: last.paragraph, at: endOf(last) };
  return from.paragraph === to.paragraph && from.at >= to.at ? null : { from, to };
}
