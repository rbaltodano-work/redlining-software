// Review's Edit mode: the next draft, written in Redline. The same screen as Review, the page where Review's drafts
// are, with only the side panel switched: under the shared head (SidePanel), Google Docs' menus (Edit, View, Insert,
// Format, Tools) and toolbar, down the side; then what has changed from the draft it started from, kept up to date
// while typing ("+12 −3 · 4 changes"), which opens into the same list of changes as Review (a change in the list takes
// the page to it); and Discard, Save and Finish at the foot. Saving keeps the draft in the browser as the project's
// draft in progress (on the timeline in the New Draft's place) and stays here; finishing adds it to the project as
// its newest draft and opens its comparison with the earlier draft.
//
// A draft is paragraphs of text with bold, italic and underline (DocumentText, TextRun), so those are the formatting
// tools; the rest work on the text: undo and redo, find and replace, symbols and today's date, capitalisation, zoom,
// spelling, word count. Formatting is read back from the page's <b>, <i> and <u> (and their CSS equivalents). A
// paste comes in as plain text, one paragraph per line. Blank paragraphs are layout, as when a .docx is read, so they
// are left out of the draft.
import { compareDocuments, normalizeRuns, runsOf, summarizeChanges, type Block, type Paragraph, type TextRun } from '@redline/diff-core';
import {
  Bold,
  Italic,
  RemoveFormatting,
  Underline,
  CalendarDays,
  CaseSensitive,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Omega,
  Redo2,
  Search,
  FileCheck2,
  SpellCheck,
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
import { createPortal } from 'react-dom';
import { formatSaved, type Draft, type DraftInProgress } from '../model.ts';
import { ALL_KINDS, ChangeRow, KindFilter, type Kind } from './Changes.tsx';
import { PX_PER_PT, docVars } from './Pages.tsx';
import { PanelHead, READING_LINE, findAnchor, useLeave, type Anchor } from './SidePanel.tsx';
import { formatCount, plural } from './ui.tsx';

/** Pause in typing before the changes are worked out again. */
const DIFF_WAIT = 150;
const ZOOMS = [50, 75, 90, 100, 125, 150, 200];
const SYMBOLS: [string, string][] = [
  ['§', 'Section sign'],
  ['¶', 'Pilcrow'],
  ['–', 'En dash'],
  ['—', 'Em dash'],
  ['…', 'Ellipsis'],
  ['“”', 'Double quotes'],
  ['’', 'Apostrophe'],
  ['©', 'Copyright'],
  ['®', 'Registered'],
  ['™', 'Trade mark'],
  ['°', 'Degree'],
  ['½', 'One half'],
];
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+';

type CaseKind = 'lower' | 'upper' | 'title';
const toCase = (text: string, kind: CaseKind) =>
  kind === 'lower'
    ? text.toLocaleLowerCase()
    : kind === 'upper'
      ? text.toLocaleUpperCase()
      : text.toLocaleLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_, before: string, l: string) => before + l.toLocaleUpperCase());

/** A text node's formatting, from the elements it sits in on the page (the nearest that says, for bold and italic). */
function formatAt(node: Node, page: HTMLElement): Omit<TextRun, 'text'> {
  let bold: boolean | undefined;
  let italic: boolean | undefined;
  let underline = false;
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
  }
  return { ...(bold && { bold: true }), ...(italic && { italic: true }), ...(underline && { underline: true }) };
}

/** One paragraph of the page as a draft's paragraph: its text and, when any is formatted, its runs. */
function readParagraph(node: Node, page: HTMLElement): Paragraph {
  const runs: TextRun[] = [];
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent ?? '').replace(/\u00a0/g, ' ');
    if (text) runs.push({ text, ...formatAt(n, page) });
  }
  if (node.nodeType === Node.TEXT_NODE) runs.push({ text: (node.textContent ?? '').replace(/\u00a0/g, ' ') });
  const text = runs.map((r) => r.text).join('');
  const tidy = normalizeRuns(runs);
  return tidy ? { text, runs: tidy } : { text };
}

/** The page's paragraphs that hold text, and their elements (for marking and finding them). */
function readPage(el: HTMLElement): { paras: Paragraph[]; nodes: HTMLElement[] } {
  const paras: Paragraph[] = [];
  const nodes: HTMLElement[] = [];
  for (const node of el.childNodes) {
    if ((node.textContent ?? '').trim() === '') continue;
    paras.push(readParagraph(node, el));
    nodes.push(node instanceof HTMLElement ? node : el);
  }
  return { paras, nodes };
}

/** A run as page content: its text inside <b>, <i> and <u> as its formatting asks. */
function runNode(r: TextRun): Node {
  let node: Node = document.createTextNode(r.text);
  for (const [on, tag] of [[r.underline, 'u'], [r.italic, 'i'], [r.bold, 'b']] as const) {
    if (!on) continue;
    const el = document.createElement(tag);
    el.append(node);
    node = el;
  }
  return node;
}

function fillPage(el: HTMLElement, paragraphs: Paragraph[]) {
  el.replaceChildren(
    ...(paragraphs.length ? paragraphs : [{ text: '' }]).map((para) => {
      const p = document.createElement('p');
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

const keepFocus = (e: ReactMouseEvent) => e.preventDefault();

export function DraftEditor({
  base,
  baseNumber,
  number,
  name,
  initial,
  saved: kept = null,
  back,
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
  /** The new draft's number in its project. */
  number: number;
  name: string;
  /** The text to start from: the base draft's, or the working copy left earlier. */
  initial: Paragraph[];
  /** The draft in progress as last saved, or null before the first save. */
  saved?: DraftInProgress | null;
  /** The back button, as Review's: Edit is the same screen in its other mode. */
  back: { label: string; onBack: () => void };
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

  const pageRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const nodes = useRef<HTMLElement[]>([]);
  const [paras, setParas] = useState<Paragraph[]>(() => initial.filter((p) => p.text.trim() !== ''));
  // What the caret is in (or the selection all has), for the toolbar's B, I and U.
  const [active, setActive] = useState({ bold: false, italic: false, underline: false });
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<Record<Kind, boolean>>(ALL_KINDS);
  const [current, setCurrent] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [fitZoom, setFitZoom] = useState(1);
  const [zoomPick, setZoomPick] = useState<'fit' | number>('fit');
  const zoom = zoomPick === 'fit' ? fitZoom : zoomPick / 100;
  const [showMarks, setShowMarks] = useState(true);
  const [spelling, setSpelling] = useState(true);
  const [find, setFind] = useState<{ replace: boolean; nonce: number } | null>(null);
  // The menu open (a menu bar name, or a toolbar menu), and whether it was opened from the keyboard.
  const [menu, setMenu] = useState<{ id: string; keys: boolean } | null>(null);

  // The page is the browser's to edit: filled once, then read back after each pause in typing.
  useLayoutEffect(() => {
    const el = pageRef.current;
    if (!el) return;
    fillPage(el, initial);
    nodes.current = readPage(el).nodes;
    // Enter starts a new paragraph (<p>), not a <div>; bold, italic and underline are <b>, <i> and <u>.
    document.execCommand('defaultParagraphSeparator', false, 'p');
    document.execCommand('styleWithCSS', false, 'false');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switched to from Review: the paragraph Review had at its reading line goes to the same place here, before the first
  // frame (and again once the page is fitted), so the text doesn't move.
  const [quiet] = useState(() => handoff !== null);
  const start = useRef(handoff);
  useLayoutEffect(() => {
    const desk = deskRef.current;
    const at = start.current;
    if (!desk || !at || nodes.current.length === 0) return;
    const el = nodes.current[findAnchor(nodes.current.map((n) => n.textContent ?? ''), at)]!;
    const top = el.getBoundingClientRect().top - desk.getBoundingClientRect().top + desk.scrollTop - at.offset;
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
      if (!at || offset <= line) at = { index, text: n.textContent ?? '', offset };
      if (offset > line) break;
    }
    return at;
  }

  // Fit to width: the page at its real width when there's room, scaled down to fit when there isn't.
  useLayoutEffect(() => {
    const desk = deskRef.current;
    if (!desk) return;
    // As Review's stacked pages (DocPane's 56px gutter each side), so the page stays put between the two modes.
    const fit = () => setFitZoom(Math.min(1, (desk.clientWidth - 112) / pageW));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(desk);
    return () => ro.disconnect();
  }, [pageW]);

  // Where the caret was on the page, so a tool used from the toolbar or a menu acts there.
  const saved = useRef<Range | null>(null);
  useEffect(() => {
    const onSel = () => {
      const sel = getSelection();
      const el = pageRef.current;
      if (sel && sel.rangeCount && el?.contains(sel.anchorNode)) {
        saved.current = sel.getRangeAt(0).cloneRange();
        const next = {
          bold: document.queryCommandState('bold'),
          italic: document.queryCommandState('italic'),
          underline: document.queryCommandState('underline'),
        };
        setActive((a) => (a.bold === next.bold && a.italic === next.italic && a.underline === next.underline ? a : next));
      }
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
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
    const read = readPage(el);
    nodes.current = read.nodes;
    setParas(read.paras);
    onChangeRef.current(read.paras);
    return read.paras;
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

  const redline = useMemo(() => compareDocuments(base.doc, { paragraphs: paras }), [base.doc, paras]);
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
  const selectAll = () => pageRef.current && restore()?.selectAllChildren(pageRef.current);
  const insert = (text: string) => (restore(), document.execCommand('insertText', false, text));
  /** Bold, italic, underline or clear formatting, on the selection or (collapsed) what is typed next. */
  const format = (cmd: 'bold' | 'italic' | 'underline' | 'removeFormat') => {
    restore();
    document.execCommand(cmd);
    document.dispatchEvent(new Event('selectionchange'));
  };
  /** Changes the capitalisation of the selected text, paragraph by paragraph so no paragraph break is lost. */
  function setCase(kind: CaseKind) {
    const sel = restore();
    const el = pageRef.current;
    if (!sel || !sel.rangeCount || !el || sel.isCollapsed) return;
    const whole = sel.getRangeAt(0);
    const parts: Range[] = [];
    for (const p of el.children) {
      if (!whole.intersectsNode(p)) continue;
      const r = document.createRange();
      r.selectNodeContents(p);
      if (whole.compareBoundaryPoints(Range.START_TO_START, r) > 0) r.setStart(whole.startContainer, whole.startOffset);
      if (whole.compareBoundaryPoints(Range.END_TO_END, r) < 0) r.setEnd(whole.endContainer, whole.endOffset);
      if (!r.collapsed) parts.push(r);
    }
    for (const r of parts.reverse()) {
      const text = r.toString();
      const next = toCase(text, kind);
      if (next === text) continue;
      sel.removeAllRanges();
      sel.addRange(r);
      document.execCommand('insertText', false, next);
    }
  }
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
    if (latest.length) onFinish(latest);
  }
  // Ctrl+S saves, as in Word and Docs, instead of the browser saving the page.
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
  // Changed since the last save (the text, as read after each pause in typing, or the name).
  const savedText = useMemo(() => (kept ? JSON.stringify(kept.paragraphs) : null), [kept]);
  const unsaved = !kept || kept.name !== name.trim() || savedText !== JSON.stringify(paras);
  const zoomLabel = zoomPick === 'fit' ? 'Fit' : `${zoomPick}%`;
  const zoomItems: MenuEntry[] = [
    { label: 'Fit to width', checked: zoomPick === 'fit', onSelect: () => setZoomPick('fit') },
    'sep',
    ...ZOOMS.map((z): MenuEntry => ({ label: `${z}%`, checked: zoomPick === z, onSelect: () => setZoomPick(z) })),
  ];
  const symbolItems: MenuEntry[] = SYMBOLS.map(([s, label]) => ({
    label,
    icon: <span className="editor-symbol">{s}</span>,
    onSelect: () => insert(s),
  }));
  const caseItems: MenuEntry[] = [
    { label: 'lowercase', onSelect: () => setCase('lower') },
    { label: 'UPPERCASE', onSelect: () => setCase('upper') },
    { label: 'Title Case', onSelect: () => setCase('title') },
  ];
  const today = () => insert(DATE_FORMAT.format(new Date()));
  const menus: { id: string; label: string; items: MenuEntry[] }[] = [
    {
      id: 'edit',
      label: 'Edit',
      items: [
        { label: 'Undo', icon: <Undo2 />, shortcut: `${mod}Z`, onSelect: undo },
        { label: 'Redo', icon: <Redo2 />, shortcut: `${mod}Y`, onSelect: redo },
        'sep',
        { label: 'Select all', shortcut: `${mod}A`, onSelect: selectAll },
        'sep',
        { label: 'Find', icon: <Search />, shortcut: `${mod}F`, onSelect: () => openFind(false) },
        { label: 'Find and replace', shortcut: `${mod}H`, onSelect: () => openFind(true) },
      ],
    },
    {
      id: 'view',
      label: 'View',
      items: [
        { label: 'Show changes', icon: <Eye />, checked: showMarks, onSelect: () => setShowMarks(!showMarks) },
        { label: 'List of changes', checked: open, disabled: changes === 0, onSelect: () => setOpen(!open) },
        'sep',
        ...zoomItems,
      ],
    },
    {
      id: 'insert',
      label: 'Insert',
      items: [{ label: 'Today’s date', icon: <CalendarDays />, onSelect: today }, 'sep', ...symbolItems],
    },
    {
      id: 'format',
      label: 'Format',
      items: [
        { label: 'Bold', icon: <Bold />, shortcut: `${mod}B`, onSelect: () => format('bold') },
        { label: 'Italic', icon: <Italic />, shortcut: `${mod}I`, onSelect: () => format('italic') },
        { label: 'Underline', icon: <Underline />, shortcut: `${mod}U`, onSelect: () => format('underline') },
        'sep',
        { head: 'Capitalisation' },
        ...caseItems,
        'sep',
        { label: 'Clear formatting', icon: <RemoveFormatting />, shortcut: `${mod}\\`, onSelect: () => format('removeFormat') },
      ],
    },
    {
      id: 'tools',
      label: 'Tools',
      items: [
        { label: 'Spelling', icon: <SpellCheck />, checked: spelling, onSelect: () => setSpelling(!spelling) },
        'sep',
        { head: `${plural(words, 'word')} · ${plural(characters, 'character')} · ${plural(paras.length, 'paragraph')}` },
      ],
    },
  ];
  const menuProps = (id: string) => ({
    open: menu?.id === id,
    keys: menu?.id === id && menu.keys,
    onOpen: (keys: boolean) => setMenu({ id, keys }),
    onClose: () => setMenu(null),
    // Pointing at another menu while one is open moves to it, as in a menu bar.
    onPoint: () => menu && menu.id !== id && setMenu({ id, keys: false }),
  });

  return (
    <div className={['review editor', quiet && 'quiet', leaving && 'leaving'].filter(Boolean).join(' ')}>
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
            onMode={(mode) => mode === 'review' && toReview()}
          />

          {/* Google Docs' menus and toolbar, down the side: the menu bar, then the tools in groups. */}
          <nav className="editor-menubar" aria-label="Menus">
            {menus.map((mn) => (
              <Menu key={mn.id} {...menuProps(mn.id)} items={mn.items} className="editor-menu-btn" label={mn.label}>
                {mn.label}
              </Menu>
            ))}
          </nav>
          <div className="editor-toolbar" role="toolbar" aria-label="Editing tools">
            <div className="editor-tool-row">
              <Tool label={`Find and replace (${mod}H)`} onClick={() => openFind(true)} pressed={find !== null}>
                <Search />
              </Tool>
              <Tool label={`Undo (${mod}Z)`} onClick={undo}>
                <Undo2 />
              </Tool>
              <Tool label={`Redo (${mod}Y)`} onClick={redo}>
                <Redo2 />
              </Tool>
              <Tool label="Spelling" onClick={() => setSpelling(!spelling)} pressed={spelling}>
                <SpellCheck />
              </Tool>
              <span className="editor-tool-sep" />
              <Menu {...menuProps('zoom')} items={zoomItems} className="editor-tool editor-tool-select" label="Zoom" wide>
                {zoomLabel}
                <ChevronDown aria-hidden="true" />
              </Menu>
            </div>
            <div className="editor-tool-row">
              <span className="editor-tool-static" title="The draft's font and size, from its Word file">
                <span className="editor-font">{font.family ?? 'Times New Roman'}</span>
                <span className="editor-size">{font.sizePt ?? 12}</span>
              </span>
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
            </div>
            <div className="editor-tool-row">
              <Menu {...menuProps('symbols')} items={symbolItems} className="editor-tool" label="Insert a symbol">
                <Omega />
              </Menu>
              <Tool label="Insert today’s date" onClick={today}>
                <CalendarDays />
              </Tool>
              <Menu {...menuProps('case')} items={caseItems} className="editor-tool" label="Capitalisation">
                <CaseSensitive />
              </Menu>
              <Tool label={`Clear formatting (${mod}\\)`} onClick={() => format('removeFormat')}>
                <RemoveFormatting />
              </Tool>
              <span className="editor-tool-sep" />
              <Tool label={showMarks ? 'Hide change bars' : 'Show change bars'} onClick={() => setShowMarks(!showMarks)} pressed={showMarks}>
                {showMarks ? <Eye /> : <EyeOff />}
              </Tool>
            </div>
          </div>

          <h2 className="side-label side-label-list">
            Changes <span className="side-count">since Draft {formatCount(baseNumber)}</span>
          </h2>
          <button className={open ? 'editor-diff open' : 'editor-diff'} aria-expanded={open} onClick={() => setOpen(!open)} disabled={changes === 0}>
            {changes === 0 ? (
              <span className="same">No changes yet</span>
            ) : (
              <>
                <span className="added">+{formatCount(wordsInserted)}</span>
                <span className="removed">−{formatCount(wordsDeleted)}</span>
                <span className="editor-diff-count">{plural(changes, 'change')}</span>
                <ChevronDown size={15} strokeWidth={1.7} aria-hidden="true" />
              </>
            )}
          </button>
          {open && changes > 0 ? (
            <>
              <KindFilter summaries={summaries} shown={shown} onShown={setShown} />
              {visible.length === 0 ? (
                <p className="changes-empty dim">No changes of the kinds selected.</p>
              ) : (
                <ol className="changes-list side-list">
                  {visible.map((s) => (
                    <li key={`${s.kind}:${s.paragraph}:${s.block}`}>
                      <ChangeRow s={s} current={s.block === current} onOpen={() => goTo(s.block)} />
                    </li>
                  ))}
                </ol>
              )}
            </>
          ) : (
            <p className="changes-empty editor-hint">
              {changes === 0
                ? 'Type on the page. What you add and take out of the earlier draft shows here as you go.'
                : 'Open the changes to see each one and go to it.'}
            </p>
          )}

          <div className="changes-foot side-foot">
            <div className="changes-nav">
              <span className="changes-pos">
                {plural(words, 'word')}
                {kept && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={unsaved ? 'editor-unsaved' : undefined}>{unsaved ? 'Not saved' : `Saved ${formatSaved(kept.savedAt)}`}</span>
                  </>
                )}
              </span>
            </div>
            <div className="changes-nav editor-actions">
              {confirming ? (
                <>
                  <span className="editor-confirm-text">{kept ? 'Discard this draft?' : 'Discard the changes?'}</span>
                  <button className="btn danger" onClick={onDiscard}>
                    Discard
                  </button>
                  <button className="btn" onClick={() => setConfirming(false)}>
                    Keep
                  </button>
                </>
              ) : (
                <>
                  <button className="btn ghost" onClick={() => setConfirming(true)} disabled={changes === 0 && !kept}>
                    Discard
                  </button>
                  <button className="btn" onClick={save} disabled={!unsaved || (changes === 0 && !kept)} title="Keep it as a draft in progress (Ctrl+S)">
                    Save
                  </button>
                  <button className="btn primary" onClick={finish} disabled={changes === 0} title="Add it to the project as its newest draft">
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
          <div className="editor-desk" ref={deskRef}>
            <div
              className="editor-sheet"
              style={{ ...vars, width: pageW, minHeight: pageH, padding: `${m.top * PX_PER_PT}px ${m.right * PX_PER_PT}px ${m.bottom * PX_PER_PT}px ${m.left * PX_PER_PT}px`, zoom } as CSSProperties}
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
                className={showMarks ? 'editor-doc' : 'editor-doc marks-off'}
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label={`${name}: the draft's text`}
                spellCheck={spelling}
                onInput={onInput}
                onPaste={onPaste}
                onKeyDown={onKeyDown}
              />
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
  children: ReactNode;
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const r = btn.current?.getBoundingClientRect();
    const w = list.current?.offsetWidth ?? 220;
    if (r) setAt({ left: Math.min(r.left, window.innerWidth - w - 8), top: r.bottom + 4 });
    if (keys) list.current?.querySelector<HTMLButtonElement>('.select-option:not(:disabled)')?.focus();
  }, [open, keys]);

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
            className={wide ? 'select-menu editor-menu wide' : 'select-menu editor-menu'}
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
