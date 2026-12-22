// Comments on a draft, as in Word's margin: each on a stretch of the text, with its replies. A comment is kept on its
// paragraph, as characters [start, end) of the paragraph's text; one over several paragraphs is on each, under one id.
// They are no part of the draft's wording: comparing two drafts takes no notice of them.
//
// An editor knows only the text as it is after a change, so where each comment has got to is worked out from the text
// before and after (carryComments).
import { diffArrays } from 'diff';
import { tokenize, type Paragraph } from './index.ts';

/** What someone wrote: a comment's own words, or a reply. */
export interface CommentNote {
  author: string;
  initials?: string;
  /** The writer's own clock, `YYYY-MM-DDTHH:MM:SS`, as Word keeps it. */
  date?: string;
  /** Line breaks part its paragraphs. */
  text: string;
}

export interface Comment extends CommentNote {
  /** Its own within the draft. */
  id: string;
  resolved?: true;
  replies?: CommentNote[];
}

/** A comment on characters [start, end) of a paragraph; on a point between two when they are the same. */
export interface PlacedComment extends Comment {
  start: number;
  end: number;
}

/** A comment whose paragraph was taken out, and what that said: it comes back if the paragraph does. */
export interface LostComment {
  comment: PlacedComment;
  paragraph: string;
}

const withComments = (p: Paragraph, comments: PlacedComment[]): Paragraph => {
  const { comments: _was, ...rest } = p;
  return comments.length ? { ...rest, comments: [...comments].sort((a, b) => a.start - b.start || a.end - b.end) } : rest;
};
const bare = (p: Paragraph): Paragraph => (p.comments ? withComments(p, []) : p);

/** A draft's comments in the order they stand, each once, with every place it is on. */
export function commentsIn(paragraphs: Paragraph[]): { comment: Comment; places: { paragraph: number; start: number; end: number }[] }[] {
  const out = new Map<string, { comment: Comment; places: { paragraph: number; start: number; end: number }[] }>();
  paragraphs.forEach((p, paragraph) => {
    for (const { start, end, ...comment } of p.comments ?? []) {
      const got = out.get(comment.id);
      if (got) got.places.push({ paragraph, start, end });
      else out.set(comment.id, { comment, places: [{ paragraph, start, end }] });
    }
  });
  return [...out.values()];
}

/** The draft with one of its comments changed, or taken away (null). */
export function editComment(paragraphs: Paragraph[], id: string, change: (c: Comment) => Comment | null): Paragraph[] {
  return paragraphs.map((p) => {
    if (!p.comments?.some((c) => c.id === id)) return p;
    return withComments(
      p,
      p.comments.flatMap((c) => {
        if (c.id !== id) return [c];
        const next = change(c);
        return next ? [{ ...next, id, start: c.start, end: c.end }] : [];
      }),
    );
  });
}

/** The draft with a comment put on it, from one place in the text to another. */
export function addComment(paragraphs: Paragraph[], comment: Comment, from: { paragraph: number; at: number }, to: { paragraph: number; at: number }): Paragraph[] {
  return paragraphs.map((p, i) => {
    if (i < from.paragraph || i > to.paragraph) return p;
    const start = i === from.paragraph ? from.at : 0;
    const end = i === to.paragraph ? to.at : p.text.length;
    if (start >= end && from.paragraph !== to.paragraph) return p;
    return withComments(p, [...(p.comments ?? []), { ...comment, start, end }]);
  });
}

/** An id no comment of the draft has. */
export function newCommentId(paragraphs: Paragraph[], lost: LostComment[] = []): string {
  let max = 0;
  for (const p of paragraphs) for (const c of p.comments ?? []) max = Math.max(max, Number(c.id) || 0);
  for (const l of lost) max = Math.max(max, Number(l.comment.id) || 0);
  return String(max + 1);
}

const BREAK = '\u0000';

/**
 * The comments of `before` put on `after`, a later state of the same text. One whose words were changed is on what stands
 * in their place; one whose words were only taken out stays at the point they were. One whose whole paragraph went is
 * lost (as in Word), and comes back when a paragraph saying the same does: an undo, or a cut and a paste.
 */
export function carryComments(before: Paragraph[], after: Paragraph[], lost: LostComment[] = []): { paragraphs: Paragraph[]; lost: LostComment[] } {
  if (lost.length === 0 && !before.some((p) => p.comments)) return { paragraphs: after.map(bare), lost };

  // Paragraphs that read the same at both ends are passed over; only the stretch between is compared.
  let head = 0;
  while (head < before.length && head < after.length && before[head]!.text === after[head]!.text) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before.at(-1 - tail)!.text === after.at(-1 - tail)!.text) tail++;
  const placed: PlacedComment[][] = after.map(() => []);
  for (let i = 0; i < head; i++) placed[i]!.push(...(before[i]!.comments ?? []));
  for (let i = 0; i < tail; i++) placed.at(-1 - i)!.push(...(before.at(-1 - i)!.comments ?? []));

  const was = before.slice(head, before.length - tail);
  const now = after.slice(head, after.length - tail);
  const gone: LostComment[] = [...lost];
  if (was.some((p) => p.comments)) {
    // Stretches of the old text and where they are in the new: kept ones, and changed ones for what replaced them.
    const tokens = (ps: Paragraph[]) => ps.flatMap((p, i) => (i ? [BREAK, ...tokenize(p.text)] : tokenize(p.text)));
    const spans: { a0: number; a1: number; b0: number; b1: number; kept: boolean }[] = [];
    let a = 0;
    let b = 0;
    for (const part of diffArrays(tokens(was), tokens(now))) {
      const length = part.value.reduce((n, t) => n + t.length, 0);
      const last = spans.at(-1);
      if (!part.added && !part.removed) spans.push({ a0: a, a1: (a += length), b0: b, b1: (b += length), kept: true });
      else {
        const span = last && !last.kept ? last : { a0: a, a1: a, b0: b, b1: b, kept: false };
        if (span !== last) spans.push(span);
        if (part.removed) span.a1 = a += length;
        else span.b1 = b += length;
      }
    }
    // The span holding the character at `x`, or the last one.
    const holding = (x: number) => spans.find((s) => x >= s.a0 && x < s.a1) ?? spans.at(-1);
    const starts: number[] = [];
    now.reduce((at, p) => (starts.push(at), at + p.text.length + 1), 0);

    let at = 0;
    for (const p of was) {
      const from = at;
      at += p.text.length + 1;
      for (const c of p.comments ?? []) {
        const s = from + c.start;
        const e = from + c.end;
        const point = s === e;
        const first = holding(s);
        const last = point ? first : holding(e - 1);
        let b0 = first ? (first.kept ? first.b0 + Math.min(s, first.a1) - first.a0 : first.b0) : 0;
        let b1 = last ? (last.kept ? last.b0 + Math.min(e, last.a1) - last.a0 : last.b1) : 0;
        if (point && !first?.kept) b1 = b0;
        if (b1 < b0) [b0, b1] = [b1, b0];
        const wholeGone = first && !first.kept && first === last && first.b0 === first.b1 && first.a0 <= from && first.a1 >= from + p.text.length;
        if (wholeGone || now.length === 0) {
          gone.push({ comment: c, paragraph: p.text });
          continue;
        }
        // On each paragraph it now runs over; on a point in the first when no words are left.
        let any = false;
        now.forEach((q, i) => {
          const start = Math.max(b0, starts[i]!);
          const end = Math.min(b1, starts[i]! + q.text.length);
          if (start < end) {
            any = true;
            join(placed[head + i]!, { ...c, start: start - starts[i]!, end: end - starts[i]! });
          }
        });
        if (!any) {
          const i = Math.max(0, starts.findLastIndex((x) => x <= b0));
          const spot = Math.min(b0 - starts[i]!, now[i]!.text.length);
          if (!placed[head + i]!.some((x) => x.id === c.id)) placed[head + i]!.push({ ...c, start: spot, end: spot });
        }
      }
    }
  }

  // Those lost come back with their paragraph.
  const still = gone.filter(({ comment, paragraph }) => {
    const i = after.findIndex((p, k) => p.text === paragraph && !placed[k]!.some((c) => c.id === comment.id));
    if (i < 0) return true;
    placed[i]!.push(comment);
    return false;
  });
  return { paragraphs: after.map((p, i) => withComments(p, placed[i]!)), lost: still };
}

/** The comments of several drafts put together on a text made from them (two markups combined): one that is in more than
 * one of them, written by the same person in the same words, is there once. */
export function gatherComments(after: Paragraph[], sources: Paragraph[][]): Paragraph[] {
  let out = after.map(bare);
  const same = (c: Comment) => JSON.stringify([c.author, c.date, c.text]);
  for (const source of sources) {
    const have = new Set(commentsIn(out).map((c) => same(c.comment)));
    for (const { comment, places } of commentsIn(carryComments(source, after).paragraphs)) {
      if (have.has(same(comment))) continue;
      const id = newCommentId(out);
      for (const { paragraph, start, end } of places) out = addComment(out, { ...comment, id }, { paragraph, at: start }, { paragraph, at: end });
    }
  }
  return out;
}

/** Puts a comment among a paragraph's, joined to a piece of itself already there (two paragraphs made one). */
function join(list: PlacedComment[], c: PlacedComment) {
  const same = list.find((x) => x.id === c.id);
  if (!same) list.push(c);
  else {
    same.start = Math.min(same.start, c.start);
    same.end = Math.max(same.end, c.end);
  }
}

/** How many states of the text a keeper remembers its comments' places in. */
const REMEMBERED = 60;

/** Keeps a draft's comments in their places while its text is edited: told the text after each change, it gives it back
 * with the comments on it. Text undone to how it was a moment ago has them exactly where they were then. */
export class CommentKeeper {
  private now: Paragraph[];
  private lost: LostComment[] = [];
  private readonly seen = new Map<string, Map<string, { paragraph: number; start: number; end: number }[]>>();

  constructor(paragraphs: Paragraph[]) {
    this.now = paragraphs;
    this.remember();
  }

  get paragraphs(): Paragraph[] {
    return this.now;
  }

  /** The text after an edit. */
  update(after: Paragraph[]): Paragraph[] {
    const carried = carryComments(this.now, after, this.lost);
    this.lost = carried.lost;
    this.now = carried.paragraphs;
    const then = this.seen.get(keyOf(after));
    if (then) {
      for (const { comment } of commentsIn(this.now)) {
        const places = then.get(comment.id);
        if (!places) continue;
        this.now = editComment(this.now, comment.id, () => null);
        this.now = this.now.map((p, i) => {
          const here = places.filter((x) => x.paragraph === i);
          return here.length ? withComments(p, [...(p.comments ?? []), ...here.map(({ start, end }) => ({ ...comment, start, end }))]) : p;
        });
      }
    }
    this.remember();
    return this.now;
  }

  /** Comments added, answered or taken away, the text as it was. */
  change(edit: (paragraphs: Paragraph[]) => Paragraph[]): Paragraph[] {
    this.now = edit(this.now);
    this.remember();
    return this.now;
  }

  newId(): string {
    return newCommentId(this.now, this.lost);
  }

  private remember() {
    const comments = commentsIn(this.now);
    if (comments.length === 0) return;
    const key = keyOf(this.now);
    this.seen.delete(key);
    this.seen.set(key, new Map(comments.map((c) => [c.comment.id, c.places])));
    if (this.seen.size > REMEMBERED) this.seen.delete(this.seen.keys().next().value!);
  }
}

/** A short stand-in for a draft's text (FNV-1a, two ways, with the length), to know it again by. */
function keyOf(paragraphs: Paragraph[]): string {
  let a = 0x811c9dc5;
  let b = 0x1000193;
  let n = 0;
  for (const p of paragraphs) {
    for (let i = 0; i <= p.text.length; i++) {
      const c = i < p.text.length ? p.text.charCodeAt(i) : 0;
      a = Math.imul(a ^ c, 0x01000193);
      b = Math.imul(b ^ c, 0x5bd1e995) ^ (b >>> 15);
      n++;
    }
  }
  return `${n}:${a}:${b}`;
}
