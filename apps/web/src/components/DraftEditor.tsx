// Review's Edit mode: the next draft, written in Redline. The same screen as Review, the page where Review's drafts
// are, with the side panel switched: under the shared head (SidePanel), what has changed from the draft it started
// from, kept up to date while typing ("+12 −3 · 4 changes"), which opens into the same list of changes as Review (a
// change in the list takes the page to it); and Discard, Save and Finish at the foot. The editing tools are all at the
// bottom of the page, in one floating pill (as Angrove's document reader keeps its controls): the changes before and
// after at its ends, in sage, and between them Find, then undo and redo, bold, italic and underline, and Insert,
// Format and View, whose menus open as cards above the pill. Saving keeps the draft in the browser as the project's
// draft in progress (on the timeline in the New Draft's place) and stays here; finishing adds it to the project as
// its newest draft and opens its comparison with the earlier draft.
//
// A draft is paragraphs of text whose runs carry bold, italic, underline, a font, a size and a colour, each paragraph
// with an alignment (DocumentText, TextRun). The pill holds, after the picture the owner gave: find, undo and redo,
// then the font and size (of the selection, or what is typed next; the draft's own when none is set), the text
// colour, B I U, and left, centre, right and justified. Formatting is read back from the page's <b>, <i>, <u>, <font>
// and inline styles; a font, size or colour that is the draft's own is left out, so it isn't counted as formatting.
// A paste comes in as plain text, one paragraph per line. Blank paragraphs are layout, as when a .docx is read, so
// they are left out of the draft.
//
// The draft's comments are beside the page, as in Read and Compare (Comments.tsx). The page knows nothing of them: a
// CommentKeeper works out where each has got to from the text before and after each change.
import { CommentKeeper, compareDocuments, findBlanks, normalizeRuns, runsOf, summarizeChanges, type Align, type Block, type Paragraph, type TextRun } from '@redline/diff-core';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Italic,
  Redo2,
  Search,
  FileCheck2,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal, flushSync } from 'react-dom';
import { formatSaved, type Draft, type DraftInProgress, type ProjectDraft } from '../model.ts';
import { DraftMenu, popupMs } from './DraftPage.tsx';
import { shortName } from './TimelinePage.tsx';
import { ALL_KINDS, ChangeItem, ChangeRow, KindFilter, type Kind } from './Changes.tsx';
import { ASIDE, CommentLayer, FROM_PAGE, hasComments, railRoom, type EditComments, type Pending } from './Comments.tsx';
import { PX_PER_PT, docVars, useRailShift } from './Pages.tsx';
import { PanelHead, READING_LINE, atTop, findAnchor, useLeave, type Anchor, type LensRef } from './SidePanel.tsx';
import { formatCount, plural } from './ui.tsx';
import { useFlown } from './workspace/zoom.ts';
import { useNarrow, usePhone } from '../breakpoints.ts';

/** Pause in typing before the changes are worked out again. */
const DIFF_WAIT = 150;
/** Saving by itself: this long after typing stops, and at least this often while it goes on. */
const SAVE_PAUSE = 2000;
const SAVE_EVERY = 5000;
/** The panel's numbers counting to those of another draft compared with. */
const COUNT_MS = 520;
const KIND_LABEL: Record<Kind, string> = { modify: 'edited', insert: 'added', delete: 'removed' };
/** The fonts offered (the draft's own first), sizes in points, and text colours (Word's darker theme colours). */
const FONTS = ['Times New Roman', 'Georgia', 'Garamond', 'Cambria', 'Arial', 'Calibri', 'Helvetica', 'Courier New'];
const SIZES = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24];
const COLORS: [string, string][] = [
  ['Automatic', '000000'],
  ['Dark grey', '595959'],
  ['Navy', '1F3864'],
  ['Blue', '2F5496'],
  ['Purple', '7030A0'],
  ['Dark red', 'C00000'],
  ['Orange', 'C55A11'],
  ['Dark green', '375623'],
];
const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

/** The draft's own font and size: runs in them carry neither. */
type BaseFont = { family: string; sizePt: number };
/** A CSS colour ("#1f3864", "rgb(31, 56, 100)") as six upper-case hex digits; undefined for anything else. */
function toHex(css: string): string | undefined {
  const h = /^#([0-9a-f]{6})$/i.exec(css.trim());
  if (h) return h[1]!.toUpperCase();
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(css.trim());
  return m ? [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase() : undefined;
}
/** A CSS size in points, to the nearest half point; undefined unless in pt or px. */
function toPt(css: string): number | undefined {
  const m = /^([\d.]+)(pt|px)$/.exec(css.trim());
  if (!m) return undefined;
  return Math.round(Number(m[1]) * (m[2] === 'px' ? 0.75 : 1) * 2) / 2;
}
const firstFamily = (css: string) => css.split(',')[0]!.trim().replace(/^["']|["']$/g, '');

/** A text node's formatting, from the elements it sits in on the page (the nearest that says, for each property). A
 * font, size or colour that is the draft's own is left out. */
function formatAt(node: Node, page: HTMLElement, base: BaseFont): Omit<TextRun, 'text'> {
  let bold: boolean | undefined;
  let italic: boolean | undefined;
  let underline = false;
  let strike = false;
  let font: string | undefined;
  let sizePt: number | undefined;
  let color: string | undefined;
  for (let el = node.parentElement; el && el !== page; el = el.parentElement) {
    const tag = el.tagName;
    const st = el.style;
    if (bold === undefined) {
      if (tag === 'B' || tag === 'STRONG') bold = true;
      else if (st.fontWeight) bold = st.fontWeight === 'bold' || st.fontWeight === 'bolder' || Number(st.fontWeight) >= 600;
    }
    if (italic === undefined) {
      if (tag === 'I' || tag === 'EM') italic = true;
      else if (st.fontStyle) italic = st.fontStyle === 'italic' || st.fontStyle === 'oblique';
    }
    if (tag === 'U' || /underline/.test(st.textDecorationLine || st.textDecoration)) underline = true;
    if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || /line-through/.test(st.textDecorationLine || st.textDecoration)) strike = true;
    if (font === undefined) {
      const face = st.fontFamily || (tag === 'FONT' ? el.getAttribute('face') : null);
      if (face) font = firstFamily(face);
    }
    if (sizePt === undefined && st.fontSize) sizePt = toPt(st.fontSize);
    if (color === undefined) {
      const c = st.color || (tag === 'FONT' ? el.getAttribute('color') : null);
      if (c) color = toHex(c);
    }
  }
  if (font && font.toLowerCase() === base.family.toLowerCase()) font = undefined;
  if (sizePt === base.sizePt) sizePt = undefined;
  if (color === '000000') color = undefined;
  return {
    ...(bold && { bold: true }),
    ...(italic && { italic: true }),
    ...(underline && { underline: true }),
    ...(strike && { strike: true }),
    ...(font && { font }),
    ...(sizePt && { sizePt }),
    ...(color && { color }),
  };
}

/** A paragraph element's alignment, when not left. */
function alignOf(node: Node): Align | undefined {
  if (!(node instanceof HTMLElement)) return undefined;
  const a = (node.style.textAlign || node.getAttribute('align') || '').toLowerCase();
  return a === 'center' || a === 'right' || a === 'justify' ? a : undefined;
}

/** One paragraph of the page as a draft's paragraph: its text, its runs when any is formatted, its alignment. */
function readParagraph(node: Node, page: HTMLElement, base: BaseFont): Paragraph {
  const runs: TextRun[] = [];
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent ?? '').replace(/\u00a0/g, ' ');
    if (text) runs.push({ text, ...formatAt(n, page, base) });
  }
  if (node.nodeType === Node.TEXT_NODE) runs.push({ text: (node.textContent ?? '').replace(/\u00a0/g, ' ') });
  const text = runs.map((r) => r.text).join('');
  const tidy = normalizeRuns(runs);
  const align = alignOf(node);
  return { text, ...(tidy && { runs: tidy }), ...(align && { align }) };
}

/** The page's paragraphs that hold text, and their elements (for marking and finding them). */
function readPage(el: HTMLElement, base: BaseFont): { paras: Paragraph[]; nodes: HTMLElement[] } {
  const paras: Paragraph[] = [];
  const nodes: HTMLElement[] = [];
  for (const node of el.childNodes) {
    if ((node.textContent ?? '').trim() === '') continue;
    paras.push(readParagraph(node, el, base));
    nodes.push(node instanceof HTMLElement ? node : el);
  }
  return { paras, nodes };
}

/** A run as page content: its text inside <b>, <i>, <u> and <s>, and a span for its font, size and colour. */
function runNode(r: TextRun): Node {
  let node: Node = document.createTextNode(r.text);
  for (const [on, tag] of [[r.strike, 's'], [r.underline, 'u'], [r.italic, 'i'], [r.bold, 'b']] as const) {
    if (!on) continue;
    const el = document.createElement(tag);
    el.append(node);
    node = el;
  }
  if (r.font || r.sizePt || r.color) {
    const span = document.createElement('span');
    if (r.font) span.style.fontFamily = `"${r.font}"`;
    if (r.sizePt) span.style.fontSize = `${r.sizePt}pt`;
    if (r.color) span.style.color = `#${r.color}`;
    span.append(node);
    node = span;
  }
  return node;
}

function fillPage(el: HTMLElement, paragraphs: Paragraph[]) {
  el.replaceChildren(
    ...(paragraphs.length ? paragraphs : [{ text: '' } as Paragraph]).map((para) => {
      const p = document.createElement('p');
      if (para.align) p.style.textAlign = para.align;
      if (para.text) p.append(...runsOf(para).map(runNode));
      else p.append(document.createElement('br'));
      return p;
    }),
  );
}

/** Where a block is on the page: its own paragraph, or for a removed one, the paragraph that now follows it. */
function pageIndex(blocks: Block[], at: number): number {
  for (let i = at; i < blocks.length; i++) {
    const b = blocks[i]!;
    if ('revisedIndex' in b) return b.revisedIndex;
  }
  for (let i = at - 1; i >= 0; i--) {
    const b = blocks[i]!;
    if ('revisedIndex' in b) return b.revisedIndex;
  }
  return 0;
}

/** A range over characters [start, end) of an element's text, across however many text nodes hold it. */
function textRange(el: Node, start: number, end: number): Range | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let at = 0;
  let started = false;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const len = n.textContent?.length ?? 0;
    if (!started && start <= at + len) {
      range.setStart(n, start - at);
      started = true;
    }
    if (started && end <= at + len) {
      range.setEnd(n, end - at);
      return range;
    }
    at += len;
  }
  return null;
}

/** The browser's largest size step, as its size command writes it in CSS mode (turned into points by setSize). */
const SIZE_STEP_7 = new Set(['xxx-large', '-webkit-xxx-large']);

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const keepFocus = (e: ReactMouseEvent) => e.preventDefault();

/** The formatting at the caret, for the pill. */
interface Active {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  font?: string;
  sizePt?: number;
  color?: string;
  align?: Align;
}
const NONE_ACTIVE: Active = { bold: false, italic: false, underline: false };
const ALIGN_CMD = { left: 'justifyLeft', center: 'justifyCenter', right: 'justifyRight', justify: 'justifyFull' } as const;

export function DraftEditor({
  base,
  baseNumber,
  drafts,
  projectName,
  number,
  name,
  initial,
  saved: kept = null,
  storage,
  back,
  lens,
  handoff = null,
  onRename,
  onChange,
  onReview,
  onDiscard,
  onSave,
  onFinish,
}: {
  /** The draft being changed: the one the new draft is compared with. */
  base: Draft;
  baseNumber: number;
  /** The project's drafts, in order: any of them can be the one the panel compares with. */
  drafts: ProjectDraft[];
  /** For the drafts' names in that menu, as the timeline gives them. */
  projectName: string;
  /** The new draft's number in its project. */
  number: number;
  name: string;
  /** The text to start from: the base draft's, or the working copy left earlier. */
  initial: Paragraph[];
  /** The draft in progress as last saved, or null before the first save. */
  saved?: DraftInProgress | null;
  /** Whether the browser has written what the app holds: "Saved" is only said once it has. */
  storage: 'saved' | 'saving' | 'failed';
  /** The back button, as Review's: Edit is the same screen in its other mode. */
  back?: { label: string; onBack: () => void };
  /** On the Desk (Workspace): the top bar goes back and switches lens, through this, so the panel shows neither. */
  lens?: LensRef;
  /** Switched to from Review: open where Review was, with no entrance but the panel's (app.css .review.quiet). */
  handoff?: Anchor | null;
  onRename: (name: string) => void;
  /** The working copy, after each pause in typing; kept by the app, so leaving and coming back loses nothing. */
  onChange: (paragraphs: Paragraph[]) => void;
  /** Back to Review (the panel's mode switch), where the reader is; the working copy is kept. */
  onReview: (at: Anchor | null) => void;
  /** Drops the working copy, and the draft in progress if it was saved, and goes back. */
  onDiscard: () => void;
  /** Keeps the text as the project's draft in progress; the editor stays open. */
  onSave: (paragraphs: Paragraph[]) => void;
  /** Adds the text to the project as its newest draft and opens the comparison. */
  onFinish: (paragraphs: Paragraph[]) => void;
}) {
  const { page, font } = base.layout;
  const pageW = page.widthPt * PX_PER_PT;
  const pageH = page.heightPt * PX_PER_PT;
  const m = page.marginPt;
  const vars = useMemo(() => docVars(base.layout), [base.layout]);
  const baseFont = useMemo<BaseFont>(() => ({ family: font.family ?? 'Times New Roman', sizePt: font.sizePt ?? 12 }), [font.family, font.sizePt]);
  const baseRef = useRef(baseFont);
  baseRef.current = baseFont;

  const pageRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const nodes = useRef<HTMLElement[]>([]);
  const [paras, setParas] = useState<Paragraph[]>(() => initial.filter((p) => p.text.trim() !== ''));
  const [keeper] = useState(() => new CommentKeeper(paras));
  const [pending, setPending] = useState<Pending | null>(null);
  // What the caret is in (or where the selection starts), for the pill: B, I, U, the font, size, colour and alignment.
  const [active, setActive] = useState<Active>(NONE_ACTIVE);
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<Record<Kind, boolean>>(ALL_KINDS);
  const [current, setCurrent] = useState<number | null>(null);
  // The draft the panel compares with (its number): the one started from, unless another is picked.
  const [against, setAgainst] = useState(baseNumber);
  // The draft compared with as last drawn: numbers that appear with a switch count up from nought.
  const drawnAgainst = useRef(against);
  useEffect(() => {
    drawnAgainst.current = against;
  }, [against]);
  const againstDoc = drafts[against - 1]?.doc ?? base.doc;
  const [confirming, setConfirming] = useState(false);
  const [deskW, setDeskW] = useState(0);
  // On a phone the page isn't shrunk to fit: its text runs the screen's width, as Read and Compare's do (Pages.tsx
  // FlowDocument), so what is typed is at a size that can be read.
  const phone = usePhone();
  const narrow = useNarrow();
  // As Review's pages (DocPane's 56px gutter each side, room for the thumbnail and for the comments), so the page stays put
  // between the two modes: at its real width when there's room, scaled down to fit when there isn't.
  const { lead, pad, scale } = railRoom(deskW, pageW, 56, !narrow && (pending !== null || hasComments(paras)) && 'centre', phone ? 0 : ASIDE);
  const zoom = phone || !deskW ? 1 : scale;
  const [desk, setDesk] = useState<HTMLDivElement | null>(null);
  // One sheet, however long.
  useRailShift(desk, lead, pad, zoom, 1e9, 0);
  const [find, setFind] = useState<{ replace: boolean; nonce: number } | null>(null);
  // The menu open (a menu bar name, or a toolbar menu), and whether it was opened from the keyboard.
  const [menu, setMenu] = useState<{ id: string; keys: boolean } | null>(null);

  // The page is the browser's to edit: filled once, then read back after each pause in typing.
  useLayoutEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    fillPage(el, initial);
    nodes.current = readPage(el, baseRef.current).nodes;
    // Enter starts a new paragraph (<p>), not a <div>; bold, italic and underline are <b>, <i> and <u>.
    document.execCommand('defaultParagraphSeparator', false, 'p');
    document.execCommand('styleWithCSS', false, 'false');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switched to from Review: the paragraph Review had at its reading line goes to the same place here, before the first
  // frame (and again once the page is fitted), so the text doesn't move.
  const zoomed = useFlown();
  const [quiet] = useState(() => handoff !== null);
  const start = useRef(handoff);
  useLayoutEffect(() => {
    const desk = deskRef.current;
    const at = start.current;
    if (!desk || !at || nodes.current.length === 0) return;
    const el = nodes.current[findAnchor(nodes.current.map((n) => n.textContent ?? ''), at)]!;
    const top = at.top ? 0 : el.getBoundingClientRect().top - desk.getBoundingClientRect().top + desk.scrollTop - at.offset;
    desk.scrollTo({ top, behavior: 'instant' });
    const id = requestAnimationFrame(() => (start.current = null));
    return () => cancelAnimationFrame(id);
  }, [zoom]);

  /** The paragraph at the reading line, for Review to open at. */
  function readAnchor(): Anchor | null {
    const desk = deskRef.current;
    if (!desk) return null;
    const top0 = desk.getBoundingClientRect().top;
    const line = desk.clientHeight * READING_LINE;
    let at: Anchor | null = null;
    for (const [index, n] of nodes.current.entries()) {
      const offset = n.getBoundingClientRect().top - top0;
      if (!at || offset <= line) at = { index, text: n.textContent ?? '', offset, top: atTop(desk) };
      if (offset > line) break;
    }
    return at;
  }

  useLayoutEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    setDesk(desk);
    const fit = () => setDeskW(desk.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(desk);
    return () => ro.disconnect();
  }, []);

  // Where the caret was on the page, so a tool used from the toolbar or a menu acts there.
  const saved = useRef<Range | null>(null);
  // A size picked with nothing selected, for what is typed next, while the caret stays where it was.
  const pendingSize = useRef<{ pt: number; node: Node; offset: number } | null>(null);
  // The points each size the toolbar set stands for: redo puts back the browser's largest step, not the points.
  const sizeOfStep = useRef(new WeakMap<HTMLElement, number>());
  useEffect(() => {
    const onSel = () => {
      const sel = getSelection();
      const el = pageRef.current;
      if (sel && sel.rangeCount && el?.contains(sel.anchorNode)) {
        saved.current = sel.getRangeAt(0).cloneRange();
        const wait = pendingSize.current;
        if (wait && !(sel.isCollapsed && sel.anchorNode === wait.node && sel.anchorOffset === wait.offset)) {
          pendingSize.current = null;
        }
        // The text the caret is at (an element's child at the offset, when the caret sits between nodes).
        const at = sel.anchorNode!;
        const node = at.nodeType === Node.ELEMENT_NODE ? (at.childNodes[sel.anchorOffset] ?? at) : at;
        const f = formatAt(node, el, baseRef.current);
        let para: Node | null = node;
        while (para && para.parentNode !== el) para = para.parentNode;
        const next: Active = {
          bold: document.queryCommandState('bold'),
          italic: document.queryCommandState('italic'),
          underline: document.queryCommandState('underline'),
          font: f.font,
          sizePt: pendingSize.current
            ? pendingSize.current.pt === baseRef.current.sizePt
              ? undefined
              : pendingSize.current.pt
            : f.sizePt,
          color: f.color,
          align: para ? alignOf(para) : undefined,
        };
        setActive((a) => ((Object.keys(next) as (keyof Active)[]).every((k) => a[k] === next[k]) ? a : next));
      }
    };
    document.addEventListener('selectionchange', onSel);
    // The waiting size, put on the first character typed (as one edit, so Ctrl+Z takes it back).
    const page = pageRef.current;
    const onBefore = (e: InputEvent) => {
      const wait = pendingSize.current;
      if (!wait || e.inputType !== 'insertText' || !e.data) return;
      e.preventDefault();
      pendingSize.current = null;
      document.execCommand('insertHTML', false, `<span style="font-size:${wait.pt}pt">${escapeHtml(e.data)}</span>`);
    };
    // After a redo, the points again in place of the browser's largest step.
    const onRedo = (e: Event) => {
      if ((e as InputEvent).inputType !== 'historyRedo' || !page) return;
      for (const x of page.querySelectorAll<HTMLElement>('[style]')) {
        const pt = SIZE_STEP_7.has(x.style.fontSize) && sizeOfStep.current.get(x);
        if (pt) x.style.fontSize = `${pt}pt`;
      }
    };
    page?.addEventListener('beforeinput', onBefore);
    page?.addEventListener('input', onRedo);
    return () => {
      document.removeEventListener('selectionchange', onSel);
      page?.removeEventListener('beforeinput', onBefore);
      page?.removeEventListener('input', onRedo);
    };
  }, []);
  function restore() {
    const el = pageRef.current;
    if (!el) return null;
    el.focus({ preventScroll: true });
    const sel = getSelection();
    if (sel && saved.current && el.contains(saved.current.startContainer)) {
      sel.removeAllRanges();
      sel.addRange(saved.current);
    }
    return sel;
  }

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const timer = useRef(0);
  function read() {
    const el = pageRef.current;
    if (!el) return [];
    // Emptied (all selected and deleted): a paragraph to type into again.
    if (!el.firstElementChild && !el.textContent) fillPage(el, [{ text: '' }]);
    const read = readPage(el, baseRef.current);
    nodes.current = read.nodes;
    const now = keeper.update(read.paras);
    setParas(now);
    onChangeRef.current(now);
    return now;
  }
  /** Comments added, answered, resolved or deleted. */
  const editComments: EditComments = (edit) => {
    flush();
    const now = keeper.change((ps) => edit(ps, keeper.newId()));
    setParas(now);
    onChangeRef.current(now);
  };
  /** The word the caret is in, to comment on with nothing selected (as Word does). */
  function wordAtCaret(): Range | null {
    const sel = getSelection();
    const el = pageRef.current;
    const at = sel?.anchorNode;
    if (!sel || !at || !el?.contains(at) || at.nodeType !== Node.TEXT_NODE) return null;
    const text = at.textContent ?? '';
    let [from, to] = [sel.anchorOffset, sel.anchorOffset];
    while (from > 0 && /\S/.test(text[from - 1]!)) from--;
    while (to < text.length && /\S/.test(text[to]!)) to++;
    if (from === to) return null;
    const range = document.createRange();
    range.setStart(at, from);
    range.setEnd(at, to);
    return range;
  }
  function onInput() {
    // A formatting key or button changes what the caret is in without moving it.
    document.dispatchEvent(new Event('selectionchange'));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(read, DIFF_WAIT);
  }
  useEffect(() => () => window.clearTimeout(timer.current), []);
  /** Hands the app the text now, rather than after the pause in typing: before leaving the editor. */
  function flush() {
    window.clearTimeout(timer.current);
    read();
  }
  // To Review: the text handed over, the panel's sections leave, then Review comes in where the reader is.
  const [leaving, leave] = useLeave();
  function toReview() {
    flush();
    const at = readAnchor();
    leave(() => onReview(at));
  }
  // The Desk's lens switch and `[` `]` keys, through the handle: the text handed over first, as going to Review.
  useEffect(() => {
    if (!lens) return;
    lens.current = {
      anchor: () => (flush(), readAnchor()),
      leave: (then) => {
        flush();
        const at = readAnchor();
        leave(() => then(at));
      },
    };
    return () => {
      lens.current = null;
    };
  });

  const redline = useMemo(() => compareDocuments(againstDoc, { paragraphs: paras }), [againstDoc, paras]);
  const summaries = useMemo(() => summarizeChanges(redline), [redline]);
  const visible = summaries.filter((s) => shown[s.kind]);
  const { wordsInserted, wordsDeleted } = redline.stats;
  const words = useMemo(() => paras.reduce((n, p) => n + (p.text.match(/\S+/g)?.length ?? 0), 0), [paras]);
  const characters = useMemo(() => paras.reduce((n, p) => n + p.text.length, 0), [paras]);

  // A bar beside each paragraph that differs from the draft it started from, in its kind's colour.
  useEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    for (const p of el.querySelectorAll('[data-change]')) p.removeAttribute('data-change');
    redline.blocks.forEach((b, i) => {
      if ((b.kind === 'modify' || b.kind === 'insert') && 'revisedIndex' in b) {
        const node = nodes.current[b.revisedIndex];
        if (node && node !== el) {
          node.dataset.change = b.kind;
          if (i === current) node.dataset.change += ' current';
        }
      }
    });
  }, [redline, current]);

  const glide = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
  /** Brings a spot on the page to a third of the way down the desk. */
  function scrollToRect(rect: DOMRect) {
    const desk = deskRef.current;
    if (!desk) return;
    const top = rect.top - desk.getBoundingClientRect().top + desk.scrollTop;
    desk.scrollTo({ top: top - desk.clientHeight * 0.3, behavior: glide() });
  }

  /** Takes the page to a change, with the caret at the end of its paragraph. */
  function goTo(block: number) {
    setCurrent(block);
    const node = nodes.current[pageIndex(redline.blocks, block)];
    const el = pageRef.current;
    if (!node || !el || !node.isConnected) return;
    scrollToRect(node.getBoundingClientRect());
    const range = document.createRange();
    range.selectNodeContents(node);
    range.collapse(false);
    const sel = getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    el.focus({ preventScroll: true });
  }

  // ---- the tools
  const undo = () => (restore(), document.execCommand('undo'));
  const redo = () => (restore(), document.execCommand('redo'));
  /** Bold, italic, underline or clear formatting, on the selection or (collapsed) what is typed next. */
  const format = (cmd: 'bold' | 'italic' | 'underline' | 'removeFormat') => {
    restore();
    document.execCommand(cmd);
    document.dispatchEvent(new Event('selectionchange'));
  };
  /** The font of the selection, or of what is typed next (<font face>, read back by formatAt). */
  const setFont = (family: string) => {
    restore();
    document.execCommand('fontName', false, family);
    document.dispatchEvent(new Event('selectionchange'));
  };
  /** The size of the selection: the browser's own size command (so Ctrl+Z takes it back), at its largest step, which is
   * then turned into the size in points it stands for. In CSS mode, so the size is always in a style attribute, which
   * undo puts back as it was (in <font size>, undo can leave the points behind when the browser reused a <font>). With
   * nothing selected, the size waits for what is typed next. */
  const setSize = (pt: number) => {
    const sel = restore();
    const el = pageRef.current;
    if (!el || !sel?.rangeCount) return;
    const r = sel.getRangeAt(0);
    if (r.collapsed) {
      pendingSize.current = { pt, node: r.startContainer, offset: r.startOffset };
      document.dispatchEvent(new Event('selectionchange'));
      return;
    }
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('fontSize', false, '7');
    document.execCommand('styleWithCSS', false, 'false');
    for (const x of el.querySelectorAll<HTMLElement>('[style]')) {
      if (!SIZE_STEP_7.has(x.style.fontSize)) continue;
      x.style.fontSize = `${pt}pt`;
      sizeOfStep.current.set(x, pt);
    }
    onInput();
  };
  /** The text colour (<font color>); Automatic is black, which is read back as no colour. */
  const setColor = (hex: string) => {
    restore();
    document.execCommand('foreColor', false, `#${hex}`);
    document.dispatchEvent(new Event('selectionchange'));
  };
  /** The alignment of the paragraphs the selection is in. */
  const setAlign = (how: keyof typeof ALIGN_CMD) => {
    restore();
    document.execCommand(ALIGN_CMD[how]);
    document.dispatchEvent(new Event('selectionchange'));
  };
  const openFind = (replace: boolean) => {
    setMenu(null);
    setFind((f) => ({ replace: replace || (f?.replace ?? false), nonce: (f?.nonce ?? 0) + 1 }));
  };

  // A paste is plain text: each line a paragraph.
  function onPaste(e: ClipboardEvent) {
    e.preventDefault();
    const lines = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').split('\n');
    lines.forEach((line, i) => {
      if (i > 0) document.execCommand('insertParagraph');
      if (line) document.execCommand('insertText', false, line);
    });
  }
  // Ctrl+B, I and U are the browser's own; Ctrl+\ clears formatting, as in Google Docs.
  function onKeyDown(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key === '\\') {
      e.preventDefault();
      format('removeFormat');
    }
  }
  // Find (Ctrl+F) and Find and replace (Ctrl+H) anywhere on the screen, in place of the browser's own find.
  const openFindRef = useRef(openFind);
  openFindRef.current = openFind;
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k !== 'f' && k !== 'h') return;
      e.preventDefault();
      openFindRef.current(k === 'h');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function save() {
    window.clearTimeout(timer.current);
    const latest = read();
    if (latest.length) onSave(latest);
  }
  function finish() {
    window.clearTimeout(timer.current);
    const latest = read();
    if (!latest.length) return;
    done.current = true;
    onFinish(latest);
  }
  function discard() {
    done.current = true;
    onDiscard();
  }
  // Finished or discarded: nothing is saved on the way out.
  const done = useRef(false);
  // Ctrl+S saves now, as in Word and Docs, instead of the browser saving the page (it saves by itself anyway).
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      saveRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const changes = summaries.length;
  // Changes from the draft it was started from (what Finish and Discard go by), whichever the panel compares with.
  const edits = useMemo(
    () => (against === baseNumber ? changes : summarizeChanges(compareDocuments(base.doc, { paragraphs: paras })).length),
    [against, baseNumber, changes, base.doc, paras],
  );
  // Comments of its own are something to save and to finish, with no word changed: a draft sent back with questions on it.
  const noted = useMemo(() => {
    const of = (ps: Paragraph[]) => JSON.stringify(ps.map((p) => p.comments ?? null));
    return edits === 0 && of(paras) !== of(base.doc.paragraphs.filter((p) => p.text.trim() !== ''));
  }, [edits, paras, base.doc]);
  const own = edits > 0 || noted;
  // Changed since the last save (the text, as read after each pause in typing, or the name).
  const savedText = useMemo(() => (kept ? JSON.stringify(kept.paragraphs) : null), [kept]);
  const unsaved = !kept || kept.name !== name.trim() || savedText !== JSON.stringify(paras);
  // Saved by itself, as in Google Docs (owner's call): a pause in typing of SAVE_PAUSE, and at least every SAVE_EVERY
  // while it goes on; then on the way out (to Review, back), unless finished or discarded. Nothing is saved until the
  // text differs from the draft it was started from.
  const toSave = unsaved && (own || !!kept);
  const status = !toSave && !kept ? 'idle' : storage === 'failed' ? 'failed' : toSave || storage === 'saving' ? 'saving' : 'saved';
  const dirtySince = useRef<number | null>(null);
  useEffect(() => {
    if (!toSave) {
      dirtySince.current = null;
      return;
    }
    dirtySince.current ??= Date.now();
    const wait = Math.max(0, Math.min(SAVE_PAUSE, dirtySince.current + SAVE_EVERY - Date.now()));
    const t = window.setTimeout(() => saveRef.current(), wait);
    return () => window.clearTimeout(t);
  }, [toSave, paras, name]);
  const last = useRef({ paras, toSave, onSave });
  last.current = { paras, toSave, onSave };
  // The tab hidden or closed: saved now, before the browser stops the page (the app writes it straight away).
  useEffect(() => {
    const away = () => {
      if (document.visibilityState === 'hidden' && last.current.toSave && !done.current) flushSync(() => saveRef.current());
    };
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, []);
  useEffect(
    () => () => {
      const l = last.current;
      if (!done.current && l.toSave && l.paras.length) l.onSave(l.paras);
    },
    [],
  );
  // For the panel: changes by kind and the blanks left to fill in.
  const kinds = useMemo(() => {
    const n: Record<Kind, number> = { modify: 0, insert: 0, delete: 0 };
    for (const s of summaries) n[s.kind]++;
    return n;
  }, [summaries]);
  const blanks = useMemo(() => findBlanks(paras), [paras]);
  // The next blank after the caret (the first, past the last), selected on the page so typing fills it in.
  function nextBlank() {
    const el = pageRef.current;
    if (!el || blanks.length === 0) return;
    // Where the caret ends, as a paragraph and how far into its text (the end of a selected blank, so it is passed).
    const sel = saved.current;
    const p = sel ? nodes.current.findIndex((n) => n.contains(sel.endContainer)) : -1;
    let o = 0;
    if (sel && p >= 0) {
      const r = document.createRange();
      r.selectNodeContents(nodes.current[p]!);
      r.setEnd(sel.endContainer, sel.endOffset);
      o = r.toString().length;
    }
    const b = blanks.find((x) => p < 0 || x.paragraph > p || (x.paragraph === p && x.start >= o)) ?? blanks[0]!;
    const node = nodes.current[b.paragraph];
    const range = node && textRange(node, b.start, b.end);
    if (!range) return;
    el.focus({ preventScroll: true });
    const s = getSelection();
    s?.removeAllRanges();
    s?.addRange(range);
    scrollToRect(range.getBoundingClientRect());
  }
  // The pill's menus: the font, the size and the colour, each ticking the one the caret is in.
  const fontNow = active.font ?? baseFont.family;
  const sizeNow = active.sizePt ?? baseFont.sizePt;
  const colorNow = active.color ?? '000000';
  const fontItems: MenuEntry[] = [baseFont.family, ...FONTS.filter((f) => f.toLowerCase() !== baseFont.family.toLowerCase())].map((f, i) => ({
    label: i === 0 ? `${f} (the draft’s)` : f,
    icon: <span className="editor-font-sample" style={{ fontFamily: `"${f}"` }}>Aa</span>,
    checked: fontNow.toLowerCase() === f.toLowerCase() ? true : undefined,
    onSelect: () => setFont(f),
  }));
  const sizeItems: MenuEntry[] = [...new Set([...SIZES, baseFont.sizePt])]
    .sort((a, b) => a - b)
    .map((z) => ({ label: z === baseFont.sizePt ? `${z} pt (the draft’s)` : `${z} pt`, checked: sizeNow === z ? true : undefined, onSelect: () => setSize(z) }));
  const colorItems: MenuEntry[] = COLORS.map(([label, hex]) => ({
    label,
    icon: <span className="editor-swatch" style={{ background: `#${hex}` }} />,
    checked: colorNow === hex ? true : undefined,
    onSelect: () => setColor(hex),
  }));
  const fresh = drawnAgainst.current !== against;
  // The drafts to compare with, in the Compare screen's list of a project's drafts (DraftMenu), under its button.
  const againstBtn = useRef<HTMLButtonElement>(null);
  const [againstMenu, setAgainstMenu] = useState<'open' | 'leaving' | null>(null);
  useEffect(() => {
    if (againstMenu !== 'leaving') return;
    const t = window.setTimeout(() => setAgainstMenu(null), popupMs());
    return () => window.clearTimeout(t);
  }, [againstMenu]);
  const closeAgainst = () => setAgainstMenu((m) => (m === 'open' ? 'leaving' : m));
  const alignNow = active.align ?? 'left';
  // Alignment as one menu, for a narrow pill (app.css .dock-align-menu).
  const ALIGNS = [
    ['left', 'Align left', <AlignLeft key="l" />],
    ['center', 'Centre', <AlignCenter key="c" />],
    ['right', 'Align right', <AlignRight key="r" />],
    ['justify', 'Justify', <AlignJustify key="j" />],
  ] as const;
  const alignItems: MenuEntry[] = ALIGNS.map(([how, label, icon]) => ({ label, icon, checked: alignNow === how ? true : undefined, onSelect: () => setAlign(how) }));
  const menuProps = (id: string) => ({
    open: menu?.id === id,
    keys: menu?.id === id && menu.keys,
    onOpen: (keys: boolean) => setMenu({ id, keys }),
    onClose: () => setMenu(null),
    // Pointing at another menu while one is open moves to it, as in a menu bar.
    onPoint: () => menu && menu.id !== id && setMenu({ id, keys: false }),
  });

  return (
    <div className={['review editor', zoomed && 'flown', quiet && 'quiet', leaving && 'leaving'].filter(Boolean).join(' ')}>
      <div className="review-body">
        <aside className="changes-panel side-panel editor-panel" aria-label="Editing tools and changes">
          <PanelHead
            back={back}
            title={
              // A field that wraps, as Review's heading does (app.css field-sizing): one line of text, no line breaks.
              <textarea
                className="side-title side-title-input"
                rows={1}
                value={name}
                onChange={(e) => onRename(e.target.value.replace(/\s*\n\s*/g, ' '))}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
                onBlur={(e) => !e.target.value.trim() && onRename(`Draft ${number}`)}
                aria-label="The new draft's name"
                spellCheck={false}
              />
            }
            sub={
              <>Changing Draft {formatCount(baseNumber)}</>
            }
            mode="edit"
            onMode={lens ? undefined : (mode) => mode === 'review' && toReview()}
          />

          <h2 className="side-label side-label-list">
            Changes <span className="side-count">since Draft {formatCount(against)}</span>
          </h2>
          {/* The draft at a glance, git-style (owner's call, after T3 Code's thread card): what has changed and by kind,
              which opens into the list of changes; whether it is saved (it saves by itself), the draft it is compared
              with (any of the project's, picked here; the numbers count to the new ones); and the blanks left. */}
          <div className="editor-summary">
            <button className={open ? 'editor-diff open' : 'editor-diff'} aria-expanded={open} onClick={() => setOpen(!open)} disabled={changes === 0}>
              {changes === 0 ? (
                <span className="same">{against === baseNumber ? 'No changes yet' : `The same as Draft ${formatCount(against)}`}</span>
              ) : (
                <>
                  <span className="added">
                    +<Count value={wordsInserted} run={against} fresh={fresh} />
                  </span>
                  <span className="removed">
                    −<Count value={wordsDeleted} run={against} fresh={fresh} />
                  </span>
                  <span className="editor-diff-count">
                    <Count value={changes} run={against} fresh={fresh} /> {changes === 1 ? 'change' : 'changes'}
                  </span>
                  <ChevronDown size={15} strokeWidth={1.7} aria-hidden="true" />
                </>
              )}
            </button>
            {changes > 0 && (
              <div className="editor-kinds">
                {(['modify', 'insert', 'delete'] as const)
                  .filter((k) => kinds[k] > 0)
                  .map((k) => (
                    <span key={k} className={`editor-kind ${k}`}>
                      <span className="editor-kind-dot" aria-hidden="true" />
                      <Count value={kinds[k]} run={against} fresh={fresh} /> {KIND_LABEL[k]}
                    </span>
                  ))}
              </div>
            )}
            <dl className="editor-rows">
              <div className="editor-row">
                <dt>Status</dt>
                <dd className={`editor-state ${status}`} aria-live="polite">
                  <span className="editor-state-dot" aria-hidden="true" />
                  {status === 'failed' ? 'Not saved, trying again' : status === 'saving' ? 'Saving…' : kept ? `Saved ${formatSaved(kept.savedAt)}` : 'Saves as you type'}
                </dd>
              </div>
              <div className="editor-row">
                <dt>Compared with</dt>
                <dd>
                  <button
                    ref={againstBtn}
                    type="button"
                    className={againstMenu === 'open' ? 'editor-against on' : 'editor-against'}
                    aria-haspopup="listbox"
                    aria-expanded={againstMenu === 'open'}
                    aria-label={`Compared with Draft ${against}. Choose another draft`}
                    onClick={() => (againstMenu === 'open' ? closeAgainst() : setAgainstMenu('open'))}
                  >
                    Draft {formatCount(against)}
                    <ChevronDown aria-hidden="true" />
                  </button>
                  {againstMenu && (
                    <DraftMenu
                      anchor={againstBtn}
                      place="under"
                      leaving={againstMenu === 'leaving'}
                      label="Compared"
                      name="Compare with"
                      choices={{
                        drafts,
                        otherId: null,
                        numberOf: (d) => drafts.indexOf(d) + 1,
                        nameOf: (d) => d.label ?? shortName(d.name, projectName),
                        onChoose: () => {},
                        onPoint: () => {},
                      }}
                      current={drafts[against - 1]?.id ?? null}
                      onChoose={(d) => {
                        setAgainst(drafts.indexOf(d) + 1);
                        setCurrent(null);
                        closeAgainst();
                      }}
                      onClose={(refocus) => {
                        closeAgainst();
                        if (refocus) againstBtn.current?.focus({ preventScroll: true });
                      }}
                    />
                  )}
                </dd>
              </div>
              <div className="editor-row">
                <dt>Blanks left</dt>
                <dd>
                  {blanks.length > 0 ? (
                    <button type="button" className="editor-blanks" onClick={nextBlank} title="Go to the next blank ([●], [____], [insert …])">
                      {formatCount(blanks.length)}
                      <ChevronRight aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="editor-blanks none">
                      None
                      <Check aria-hidden="true" />
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </div>
          {open && changes > 0 ? (
            <>
              <KindFilter summaries={summaries} shown={shown} onShown={setShown} />
              <ol className={visible.length === 0 ? 'changes-list side-list empty' : 'changes-list side-list'}>
                {summaries.map((s) => (
                  <ChangeItem key={`${s.kind}:${s.paragraph}:${s.block}`} hidden={!shown[s.kind]}>
                    <ChangeRow s={s} current={s.block === current} onOpen={() => goTo(s.block)} />
                  </ChangeItem>
                ))}
              </ol>
              {visible.length === 0 && <p className="changes-empty filtered dim">No changes of the kinds selected.</p>}
            </>
          ) : (
            changes === 0 && (
              <p className="changes-empty editor-hint">
                Type on the page. What you add and take out of the earlier draft shows here as you go.
              </p>
            )
          )}

          <div className="changes-foot side-foot">
            <div className="changes-nav">
              <span className="changes-pos">{plural(words, 'word')}</span>
            </div>
            <div className="changes-nav editor-actions">
              {confirming ? (
                <>
                  <span className="editor-confirm-text">Discard this draft?</span>
                  <button className="btn danger" onClick={discard}>
                    Discard
                  </button>
                  <button className="btn" onClick={() => setConfirming(false)}>
                    Keep
                  </button>
                </>
              ) : (
                <>
                  <button className="btn ghost" onClick={() => setConfirming(true)} disabled={!own && !kept}>
                    Discard
                  </button>
                  <button className="btn primary" onClick={finish} disabled={!own} title="Add it to the project as its newest draft">
                    <FileCheck2 size={15} strokeWidth={1.7} aria-hidden="true" />
                    Finish Draft {formatCount(number)}
                  </button>
                </>
              )}
            </div>
          </div>
        </aside>

        <section className="review-docs editor-stage" aria-label="The new draft">
          {find && (
            <FindBar
              key="find"
              page={pageRef}
              version={paras}
              replace={find.replace}
              nonce={find.nonce}
              onReplaceMode={() => setFind((f) => f && { ...f, replace: !f.replace })}
              onScrollTo={scrollToRect}
              onClose={() => {
                setFind(null);
                restore();
              }}
            />
          )}
          <div className="editor-desk" ref={deskRef} style={{ ...(lead && { paddingLeft: lead }), ...(pad && { paddingRight: pad }) }}>
            <div
              className={phone ? 'editor-sheet flow' : 'editor-sheet'}
              style={
                (phone
                  ? vars
                  : { ...vars, width: pageW, minHeight: pageH, padding: `${m.top * PX_PER_PT}px ${m.right * PX_PER_PT}px ${m.bottom * PX_PER_PT}px ${m.left * PX_PER_PT}px`, zoom }) as CSSProperties
              }
              onMouseDown={(e) => {
                // A press in the margins puts the caret in the text, as in a word processor.
                if (e.target === e.currentTarget) {
                  e.preventDefault();
                  pageRef.current?.focus();
                }
              }}
            >
              <div
                ref={pageRef}
                className="editor-doc"
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label={`${name}: the draft's text`}
                spellCheck
                onInput={onInput}
                onPaste={onPaste}
                onKeyDown={onKeyDown}
              />
            </div>
            <CommentLayer
              desk={desk}
              paragraphs={paras}
              units={() => nodes.current.map((el, paragraph) => ({ el, paragraph }))}
              settle={flush}
              word={wordAtCaret}
              version={`${zoom} ${deskW} ${paras.length}`}
              left={(deskW + lead - pad + pageW * zoom) / 2 + FROM_PAGE}
              pending={pending}
              onPending={setPending}
              onEdit={editComments}
            />
          </div>
          {/* Everything for editing, floating over the foot of the page. */}
          <div className="editor-dock-wrap">
          <div className="editor-dock" role="toolbar" aria-label="Editing tools">
            <div className="dock-tools">
              <Tool label={`Find and replace (${mod}H)`} onClick={() => openFind(true)} pressed={find !== null}>
                <Search />
              </Tool>
              <Tool label={`Undo (${mod}Z)`} onClick={undo}>
                <Undo2 />
              </Tool>
              <Tool label={`Redo (${mod}Y)`} onClick={redo}>
                <Redo2 />
              </Tool>
              <span className="editor-tool-sep" />
              <Menu {...menuProps('font')} items={fontItems} className="editor-tool dock-pick dock-font" label={`Font: ${fontNow}`} place="above">
                <span className="dock-pick-label" style={{ fontFamily: `"${fontNow}"` }}>{fontNow}</span>
                <span className="dock-font-short" style={{ fontFamily: `"${fontNow}"` }} aria-hidden="true">Aa</span>
                <ChevronDown aria-hidden="true" />
              </Menu>
              <Menu {...menuProps('size')} items={sizeItems} className="editor-tool dock-pick" label={`Size: ${sizeNow} pt`} place="above">
                <span className="dock-pick-label">{sizeNow}<span className="dock-label"> pt</span></span>
                <ChevronDown aria-hidden="true" />
              </Menu>
              <Menu {...menuProps('color')} items={colorItems} className="editor-tool dock-color" label="Text colour" place="above">
                <span className="dock-color-dot" style={{ background: `#${colorNow}` }} aria-hidden="true" />
              </Menu>
              <span className="editor-tool-sep" />
              <Tool label={`Bold (${mod}B)`} onClick={() => format('bold')} pressed={active.bold}>
                <Bold />
              </Tool>
              <Tool label={`Italic (${mod}I)`} onClick={() => format('italic')} pressed={active.italic}>
                <Italic />
              </Tool>
              <Tool label={`Underline (${mod}U)`} onClick={() => format('underline')} pressed={active.underline}>
                <Underline />
              </Tool>
              <span className="editor-tool-sep" />
              <span className="dock-align-group">
                <Tool label="Align left" onClick={() => setAlign('left')} pressed={alignNow === 'left'}>
                  <AlignLeft />
                </Tool>
                <Tool label="Centre" onClick={() => setAlign('center')} pressed={alignNow === 'center'}>
                  <AlignCenter />
                </Tool>
                <Tool label="Align right" onClick={() => setAlign('right')} pressed={alignNow === 'right'}>
                  <AlignRight />
                </Tool>
                <Tool label="Justify" onClick={() => setAlign('justify')} pressed={alignNow === 'justify'}>
                  <AlignJustify />
                </Tool>
              </span>
              <span className="dock-align-menu">
                <Menu {...menuProps('align')} items={alignItems} className="editor-tool dock-pick" label="Alignment" place="above">
                  {ALIGNS.find(([how]) => how === alignNow)![2]}
                  <ChevronDown aria-hidden="true" />
                </Menu>
              </span>
            </div>
          </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/** A toolbar button: an icon, its name as the tooltip. The press keeps the caret on the page. */
function Tool({ label, onClick, pressed, children }: { label: string; onClick: () => void; pressed?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      className="editor-tool"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onMouseDown={keepFocus}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/**
 * A number in the panel. When `run` changes (another draft compared with) it counts from the number shown to the new
 * one, easing out; otherwise (typing) it simply changes.
 */
function Count({ value, run, fresh = false }: { value: number; run: unknown; fresh?: boolean }) {
  // Shown because of the switch (there was nothing to count before): from nought.
  const [shown, setShown] = useState(fresh ? 0 : value);
  const at = useRef(fresh ? 0 : value);
  const lastRun = useRef(fresh ? null : run);
  // The number being counted to: a count cut off (React runs effects twice in development) carries on.
  const goal = useRef<number | null>(null);
  useEffect(() => {
    const from = at.current;
    const counts =
      (lastRun.current !== run || goal.current === value) && from !== value && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    lastRun.current = run;
    if (!counts) {
      goal.current = null;
      at.current = value;
      setShown(value);
      return;
    }
    goal.current = value;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const k = Math.min(1, (now - start) / COUNT_MS);
      const v = Math.round(from + (value - from) * (1 - (1 - k) ** 3));
      at.current = v;
      setShown(v);
      if (k < 1) frame = requestAnimationFrame(step);
      else goal.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [value, run]);
  return <>{formatCount(shown)}</>;
}

type MenuEntry = 'sep' | { head: string } | { label: string; icon?: ReactNode; shortcut?: string; checked?: boolean; disabled?: boolean; onSelect: () => void };

/**
 * A button that opens a list under it (the menu bar's menus, the toolbar's zoom, symbols and capitalisation). Pressed
 * with the pointer, the caret stays on the page and the list is picked from with the pointer; opened from the
 * keyboard, the focus goes into the list (arrows move, Enter picks). Escape or a press elsewhere closes it.
 */
function Menu({
  open,
  keys,
  onOpen,
  onClose,
  onPoint,
  items,
  className,
  label,
  wide = false,
  place = 'below',
  children,
}: {
  open: boolean;
  keys: boolean;
  onOpen: (keys: boolean) => void;
  onClose: () => void;
  onPoint: () => void;
  items: MenuEntry[];
  className: string;
  label: string;
  /** Lists choices, one ticked: leaves room for the tick. */
  wide?: boolean;
  /** Above the button, centred on it, as a card (the pill's menus at the bottom of the page). */
  place?: 'below' | 'above';
  children: ReactNode;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const r = btn.current?.getBoundingClientRect();
    const w = list.current?.offsetWidth ?? 220;
    const h = list.current?.offsetHeight ?? 0;
    if (r && place === 'above') {
      const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
      // Clear of the pill (its edge is 10px under the button) by 12px, as the reader's cards are.
      setAt({ left, top: Math.max(8, r.top - 22 - h) });
    } else if (r) setAt({ left: Math.min(r.left, window.innerWidth - w - 8), top: r.bottom + 4 });
    if (keys) list.current?.querySelector<HTMLButtonElement>('.select-option:not(:disabled)')?.focus();
  }, [open, keys, place]);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (list.current?.contains(t) || btn.current?.contains(t)) return;
      onClose();
    };
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      onClose();
      if (keys) btn.current?.focus();
    };
    document.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', esc, true);
    };
  }, [open, keys, onClose]);

  function onListKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const opts = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('.select-option:not(:disabled)') ?? []);
    const i = opts.indexOf(document.activeElement as HTMLButtonElement);
    const n = opts.length;
    opts[e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n]?.focus();
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={open ? `${className} on` : className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={className.includes('editor-tool') ? label : undefined}
        onMouseDown={keepFocus}
        onPointerEnter={onPoint}
        // A click with no pointer (detail 0) came from the keyboard.
        onClick={(e) => (open ? onClose() : onOpen(e.detail === 0))}
      >
        {children}
      </button>
      {open &&
        createPortal(
          <div
            ref={list}
            className={['select-menu editor-menu', wide && 'wide', place === 'above' && 'dock-menu'].filter(Boolean).join(' ')}
            role="menu"
            aria-label={label}
            style={at ?? { left: -9999, top: 0 }}
            onMouseDown={keepFocus}
            onKeyDown={onListKey}
          >
            {items.map((item, i) =>
              item === 'sep' ? (
                <span key={i} className="editor-menu-sep" role="separator" />
              ) : 'head' in item ? (
                <span key={i} className="select-menu-head">
                  {item.head}
                </span>
              ) : (
                <button
                  key={i}
                  type="button"
                  className="select-option"
                  role={item.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
                  aria-checked={item.checked}
                  disabled={item.disabled}
                  onClick={() => {
                    onClose();
                    item.onSelect();
                  }}
                >
                  <span className="select-option-icon editor-menu-icon">{item.checked ? <Check /> : item.icon}</span>
                  <span className="select-option-text">{item.label}</span>
                  {item.shortcut && <span className="select-option-meta">{item.shortcut}</span>}
                </button>
              ),
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/**
 * Find and replace, over the top right of the page: every match lit on the page (the CSS Custom Highlight API, so
 * the text itself isn't touched), the current one stronger and scrolled to. Enter goes to the next, Shift+Enter the
 * one before, Escape closes. Replacing types the new words in, so each replacement can be undone.
 */
function FindBar({
  page,
  version,
  replace,
  nonce,
  onReplaceMode,
  onScrollTo,
  onClose,
}: {
  page: RefObject<HTMLDivElement | null>;
  /** Changes whenever the page's text has been read again, so the matches are found again. */
  version: unknown;
  replace: boolean;
  /** Asked to open again (Ctrl+F while open): the find field takes the focus. */
  nonce: number;
  onReplaceMode: () => void;
  onScrollTo: (rect: DOMRect) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [index, setIndex] = useState(0);
  const [matches, setMatches] = useState<Range[]>([]);
  const findRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (replace && query ? replaceRef : findRef).current?.select();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  // Every match, paragraph by paragraph (a match doesn't run across a paragraph break).
  function search(): Range[] {
    const el = page.current;
    if (!el || !query) return [];
    const needle = matchCase ? query : query.toLocaleLowerCase();
    const found: Range[] = [];
    for (const p of el.childNodes) {
      const raw = p.textContent ?? '';
      const text = matchCase ? raw : raw.toLocaleLowerCase();
      for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) {
        const r = textRange(p, i, i + needle.length);
        if (r) found.push(r);
      }
    }
    return found;
  }
  useEffect(() => {
    const found = search();
    setMatches(found);
    setIndex((i) => Math.min(i, Math.max(0, found.length - 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, matchCase, version]);

  // Lit on the page.
  useEffect(() => {
    const hl = typeof Highlight === 'undefined' ? null : CSS.highlights;
    if (!hl) return;
    hl.set('find', new Highlight(...matches));
    const cur = matches[index];
    if (cur) hl.set('find-current', new Highlight(cur));
    else hl.delete('find-current');
    return () => {
      hl.delete('find');
      hl.delete('find-current');
    };
  }, [matches, index]);

  function go(step: number) {
    if (!matches.length) return;
    const next = (index + step + matches.length) % matches.length;
    setIndex(next);
    const r = matches[next];
    if (r) onScrollTo(r.getBoundingClientRect());
  }
  useEffect(() => {
    const r = matches[index];
    if (r && query) onScrollTo(r.getBoundingClientRect());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, matchCase]);

  function typeOver(r: Range) {
    const sel = getSelection();
    if (!sel || !page.current) return;
    page.current.focus({ preventScroll: true });
    sel.removeAllRanges();
    sel.addRange(r);
    document.execCommand('insertText', false, replacement);
  }
  function replaceOne() {
    const r = matches[index];
    if (!r) return;
    typeOver(r);
    const found = search();
    setMatches(found);
    setIndex((i) => Math.min(i, Math.max(0, found.length - 1)));
    replaceRef.current?.focus();
  }
  function replaceAll() {
    // From the last, so the earlier ranges stay where they are.
    for (const r of [...matches].reverse()) typeOver(r);
    setMatches(search());
    setIndex(0);
    replaceRef.current?.focus();
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      go(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="find-bar" role="search" aria-label="Find and replace">
      <div className="find-row">
        <input
          ref={findRef}
          className="find-input"
          value={query}
          placeholder="Find in draft"
          aria-label="Find"
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKey}
          autoFocus
        />
        <span className="find-count" aria-live="polite">
          {query ? (matches.length ? `${formatCount(index + 1)} of ${formatCount(matches.length)}` : 'None') : ''}
        </span>
        <button className="icon-btn" onClick={() => go(-1)} disabled={!matches.length} aria-label="Previous match" title="Previous (Shift+Enter)">
          <ChevronUp size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <button className="icon-btn" onClick={() => go(1)} disabled={!matches.length} aria-label="Next match" title="Next (Enter)">
          <ChevronDown size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
        <button className="icon-btn" onClick={onClose} aria-label="Close find" title="Close (Esc)">
          <X size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
      {replace && (
        <div className="find-row">
          <input
            ref={replaceRef}
            className="find-input"
            value={replacement}
            placeholder="Replace with"
            aria-label="Replace with"
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                replaceOne();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              }
            }}
          />
          <button className="btn" onClick={replaceOne} disabled={!matches.length}>
            Replace
          </button>
          <button className="btn" onClick={replaceAll} disabled={!matches.length}>
            All
          </button>
        </div>
      )}
      <div className="find-foot">
        <label className="find-case">
          <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
          Match case
        </label>
        <button className="text-btn" onClick={onReplaceMode}>
          {replace ? 'Find only' : 'Replace…'}
        </button>
      </div>
    </div>
  );
}
