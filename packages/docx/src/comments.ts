// Word's comments: who wrote each, when and what (word/comments.xml), and which answer which or are resolved
// (word/commentsExtended.xml). What a comment is on is marked in the body, which index.ts and write.ts read and write.
import type { Comment, CommentNote, DocumentText } from '@redline/diff-core';
import type { Element } from '@xmldom/xmldom';
import { attr, xmlText } from './escape.ts';
import { W, childrenOf, parseXml } from './xml.ts';

const W14 = 'http://schemas.microsoft.com/office/word/2010/wordml';
const W15 = 'http://schemas.microsoft.com/office/word/2012/wordml';

export const COMMENT_PARTS = ['word/comments.xml', 'word/commentsExtended.xml'];

/** Comments by Word's id, each with its replies; a reply isn't there under its own. */
export type CommentBodies = Map<string, Comment>;

export function readComments(files: Record<string, Uint8Array>): CommentBodies {
  const out: CommentBodies = new Map();
  const dom = parseXml(files['word/comments.xml']);
  if (!dom) return out;
  const found: { id: string; paraId: string; note: CommentNote }[] = [];
  const list = dom.getElementsByTagNameNS(W, 'comment');
  for (let i = 0; i < list.length; i++) {
    const c = list[i]!;
    const paragraphs = c.getElementsByTagNameNS(W, 'p');
    const lines: string[] = [];
    for (let k = 0; k < paragraphs.length; k++) lines.push(plainText(paragraphs[k]!));
    const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?/.exec(c.getAttributeNS(W, 'date') ?? '')?.[0];
    const initials = c.getAttributeNS(W, 'initials');
    found.push({
      id: c.getAttributeNS(W, 'id') ?? '',
      // The one its last paragraph has stands for the comment.
      paraId: paragraphs[paragraphs.length - 1]?.getAttributeNS(W14, 'paraId') ?? '',
      note: {
        author: c.getAttributeNS(W, 'author')?.trim() || 'Unknown',
        ...(initials && { initials }),
        ...(date && { date: date.length === 16 ? `${date}:00` : date }),
        text: lines.join('\n').trim(),
      },
    });
  }

  const parentOf = new Map<string, string>();
  const done = new Set<string>();
  const extended = parseXml(files['word/commentsExtended.xml'])?.getElementsByTagNameNS(W15, 'commentEx');
  for (let i = 0; i < (extended?.length ?? 0); i++) {
    const e = extended![i]!;
    const paraId = e.getAttributeNS(W15, 'paraId') ?? '';
    const parent = e.getAttributeNS(W15, 'paraIdParent');
    if (parent) parentOf.set(paraId, parent);
    if (['1', 'true'].includes(e.getAttributeNS(W15, 'done') ?? '')) done.add(paraId);
  }
  const byPara = new Map(found.filter((c) => c.paraId).map((c) => [c.paraId, c]));
  const rootOf = (c: (typeof found)[number]) => {
    const seen = new Set<string>();
    for (let at = c; ; ) {
      const parent = byPara.get(parentOf.get(at.paraId) ?? '');
      if (!parent || seen.has(parent.paraId)) return at;
      seen.add(parent.paraId);
      at = parent;
    }
  };
  for (const c of found) if (rootOf(c) === c) out.set(c.id, { id: c.id, ...c.note, ...(done.has(c.paraId) && { resolved: true }) });
  for (const c of found) {
    const root = rootOf(c);
    if (root === c) continue;
    const parent = out.get(root.id);
    if (parent) (parent.replies ??= []).push(c.note);
  }
  return out;
}

function plainText(el: Element): string {
  let out = '';
  for (const c of childrenOf(el)) {
    if (c.localName === 't') out += c.textContent ?? '';
    else if (c.localName === 'tab' && el.localName === 'r') out += '\t';
    else if (c.localName === 'br' || c.localName === 'cr') out += '\n';
    else if (!['pPr', 'rPr', 'del', 'moveFrom', 'instrText'].includes(c.localName ?? '')) out += plainText(c);
  }
  return out;
}

/** A draft's comments made ready to write: where each begins and ends, and the parts that hold what they say. */
export class CommentWriter {
  /** Before character `at` of a paragraph: comments beginning there, and those that ended there. */
  private readonly begin = new Map<string, number[]>();
  private readonly finish = new Map<string, number[]>();
  readonly parts: Record<string, string> = {};

  constructor(doc: DocumentText | undefined) {
    const threads = new Map<string, { comment: Comment; first: [number, number]; last: [number, number] }>();
    doc?.paragraphs.forEach((p, i) => {
      for (const { start, end, ...comment } of p.comments ?? []) {
        const got = threads.get(comment.id);
        if (got) got.last = [i, end];
        else threads.set(comment.id, { comment, first: [i, start], last: [i, end] });
      }
    });
    if (threads.size === 0) return;

    let id = 0;
    let comments = '';
    let extended = '';
    const put = (map: Map<string, number[]>, [p, at]: [number, number], n: number) => map.set(`${p}:${at}`, [...(map.get(`${p}:${at}`) ?? []), n]);
    for (const { comment, first, last } of threads.values()) {
      let parent = '';
      for (const note of [comment, ...(comment.replies ?? [])]) {
        const n = id++;
        // Any eight hex digits under 80000000, its own in the file.
        const paraId = (0x10000000 + n).toString(16).toUpperCase();
        // A reply is on the same words as what it answers.
        put(this.begin, first, n);
        put(this.finish, last, n);
        comments += commentXml(note, n, paraId);
        extended += `<w15:commentEx w15:paraId="${paraId}"${parent && ` w15:paraIdParent="${parent}"`} w15:done="${comment.resolved ? 1 : 0}"/>`;
        parent ||= paraId;
      }
    }
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const spaces = `xmlns:w="${W}" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="${W14}" xmlns:w15="${W15}" mc:Ignorable="w14 w15"`;
    this.parts['word/comments.xml'] = `${head}<w:comments ${spaces}>${comments}</w:comments>`;
    this.parts['word/commentsExtended.xml'] = `${head}<w15:commentsEx ${spaces}>${extended}</w15:commentsEx>`;
  }

  /** The places in a paragraph's text where comments begin or end. */
  cuts(paragraph: number): number[] {
    const out = new Set<number>();
    for (const map of [this.begin, this.finish]) for (const key of map.keys()) if (key.startsWith(`${paragraph}:`)) out.add(Number(key.slice(key.indexOf(':') + 1)));
    return [...out].sort((a, b) => a - b);
  }

  /** The marks at a place in a paragraph: ends first, so one comment ends before the next begins; a comment on a point
   * begins and ends at once. */
  marksAt(paragraph: number, at: number): string {
    const key = `${paragraph}:${at}`;
    const begin = this.begin.get(key) ?? [];
    const finish = this.finish.get(key) ?? [];
    const start = (n: number) => `<w:commentRangeStart w:id="${n}"/>`;
    const end = (n: number) => `<w:commentRangeEnd w:id="${n}"/><w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:commentReference w:id="${n}"/></w:r>`;
    const points = finish.filter((n) => begin.includes(n));
    return (
      finish.filter((n) => !points.includes(n)).map(end).join('') +
      points.map(start).join('') +
      points.map(end).join('') +
      begin.filter((n) => !points.includes(n)).map(start).join('')
    );
  }
}

const initialsOf = (author: string) => author.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 3).toUpperCase();

function commentXml(note: CommentNote, id: number, paraId: string): string {
  const lines = note.text.split('\n');
  const body = lines
    .map((line, i) => {
      const last = i === lines.length - 1;
      const mark = i === 0 ? '<w:r><w:rPr><w:rStyle w:val="CommentReference"/></w:rPr><w:annotationRef/></w:r>' : '';
      return `<w:p${last ? ` w14:paraId="${paraId}"` : ''}><w:pPr><w:pStyle w:val="CommentText"/></w:pPr>${mark}<w:r><w:t xml:space="preserve">${xmlText(line)}</w:t></w:r></w:p>`;
    })
    .join('');
  // Word writes the author's own clock with a Z after it.
  const date = note.date ? ` w:date="${attr(note.date)}Z"` : '';
  return `<w:comment w:id="${id}" w:author="${attr(note.author)}"${date} w:initials="${attr(note.initials ?? initialsOf(note.author))}">${body}</w:comment>`;
}
