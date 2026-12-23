// Comments on a draft, as in Word's margin: a card for each beside the page, level with the words it is about, which
// are tinted; with its replies, and buttons to answer, resolve and delete. The same in Read, Compare and Write. Select
// words and press the button that comes up at the page's edge (or Ctrl+Alt+M, as in Word) to add one. They go out with
// the draft's Word files and come in with them, so they carry a name: asked for with the first comment, and kept in
// Settings.
//
// The cards lie in the page's own scroller (the desk), so they move with it. A card that would lie over the one above is
// moved down; the one that is open is level with its words, and the others make way. In a narrow window there is no
// room beside the page, so they are a list under it, each with the words it is about.
import { addComment, commentsIn, editComment, type Comment, type CommentNote, type Paragraph } from '@redline/diff-core';
import { Check, MessageSquarePlus, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useNarrow } from '../breakpoints.ts';
import { useSettings } from '../settings.ts';
import { rangeIn, stretchOf, type Stretch, type Unit } from './pageText.ts';
import { plural } from './ui.tsx';

/** Changes a draft's comments. Calls `edit` before it returns, with the paragraphs as they are and an id for a new comment. */
export type EditComments = (edit: (paragraphs: Paragraph[], newId: string) => Paragraph[]) => void;

/** A card's width, its distance from the page, and from the desk's edge. */
const CARD = 272;
export const FROM_PAGE = 20;
const FROM_EDGE = 16;
/** Room the cards need to the right of the page. */
export const RAIL_ROOM = FROM_PAGE + CARD + FROM_EDGE;
/** The least room to the left of a page with cards on its right. */
const SIDE = 24;
/** Room kept to the left of the page for Compare's thumbnail of the other draft (workspace.css `.docs-against`): the least
 * it can be drawn in. The same in Read, Compare and Write, so the page doesn't move between them. */
export const ASIDE = 124;
/** Between two cards. */
const GAP = 8;

/**
 * Where the page goes with something beside it: cards on its right (`rail`), Compare's thumbnail on its left (`aside`, the
 * room it needs). `lead` is taken off the desk's left and `pad` off its right, no more than they need, so on a wide
 * screen the page stays in the middle; `scale` fits the page to what is left.
 */
export function railRoom(width: number, pageW: number, gutter: number, rail: false | 'centre' | 'start', aside = 0): { lead: number; pad: number; scale: number } {
  // The room kept each side of the page gives way first, before its text gets smaller.
  const side = rail ? Math.min(gutter, SIDE) : gutter;
  const fit = (room: number) => (width > 0 ? Math.max(0, Math.min(1, room / pageW)) : 0);
  if (rail === 'start') {
    const pad = RAIL_ROOM - side;
    return { lead: 0, pad, scale: fit(width - pad - side * 2) };
  }
  const left = aside || side;
  const right = rail ? RAIL_ROOM : aside ? Math.min(gutter, SIDE) : gutter;
  const scale = fit(width - left - right);
  const w = pageW * scale;
  // In the middle, or as near as what is beside it lets it be.
  const x = Math.max(left, Math.min((width - w) / 2, width - right - w));
  const off = 2 * x + w - width;
  return { lead: off > 0.5 ? off : 0, pad: off < -0.5 ? -off : 0, scale };
}

export const hasComments = (paragraphs: Paragraph[]) => paragraphs.some((p) => p.comments?.length);

/** Word's idea of the time: the writer's own clock. */
export function localStamp(d: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}
/** "Dana Cole" is DC, "dana" D. */
export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => /[\p{L}\p{N}]/u.exec(w)?.[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase();

const THIS_YEAR = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const OTHER_YEAR = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
function when(date: string | undefined): string {
  const d = date ? new Date(date) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return (d.getFullYear() === new Date().getFullYear() ? THIS_YEAR : OTHER_YEAR).format(d);
}

/** A comment being written: the characters it is about, and the same on the page, which keeps its place as the text around it changes. */
export interface Pending {
  at: Stretch;
  range: Range;
}

export function CommentLayer({
  desk,
  paragraphs,
  units,
  settle,
  word,
  version,
  left,
  pending,
  onPending,
  onEdit,
}: {
  /** What the pages scroll in, and these with them. */
  desk: HTMLElement | null;
  paragraphs: Paragraph[];
  /** The paragraphs' words on the pages, in order. */
  units: () => Unit[];
  /** Brings `paragraphs` up to date with the page before the selection is read (the editor's come after a pause). */
  settle?: () => void;
  /** With nothing selected, the word the caret is in, for the shortcut. */
  word?: () => Range | null;
  /** Changes whenever the pages have been laid out again. */
  version: unknown;
  /** The cards' left edge (px from the desk's). */
  left: number;
  pending: Pending | null;
  onPending: (p: Pending | null) => void;
  onEdit: EditComments;
}) {
  const threads = useMemo(() => commentsIn(paragraphs), [paragraphs]);
  const [active, setActive] = useState<string | null>(null);
  const [offer, setOffer] = useState<{ left: number; top: number } | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const { settings, update } = useSettings();
  const unitsRef = useRef(units);
  unitsRef.current = units;

  /** A comment's words on the page. */
  const rangesOf = (list: Unit[], places: { paragraph: number; start: number; end: number }[]) =>
    places.flatMap(({ paragraph, start, end }) => list.filter((u) => u.paragraph === paragraph).flatMap((u) => rangeIn(u.el, start, end) ?? []));
  const placesOf = ({ from, to }: Stretch) => {
    const out: { paragraph: number; start: number; end: number }[] = [];
    for (let p = from.paragraph; p <= to.paragraph; p++) out.push({ paragraph: p, start: p === from.paragraph ? from.at : 0, end: p === to.paragraph ? to.at : (paragraphs[p]?.text.length ?? 0) });
    return out;
  };

  // The words commented on, tinted without touching the text (as Find's matches are); the open comment's stronger.
  useLayoutEffect(() => {
    const hl = typeof Highlight === 'undefined' ? null : CSS.highlights;
    if (!hl || !desk) return;
    const list = unitsRef.current();
    const all = new Highlight();
    const on = new Highlight();
    on.priority = 1;
    for (const { comment, places } of threads) {
      if (comment.resolved && comment.id !== active) continue;
      for (const r of rangesOf(list, places)) (comment.id === active ? on : all).add(r);
    }
    if (pending) for (const r of rangesOf(list, placesOf(pending.at))) on.add(r);
    hl.set('comment', all);
    hl.set('comment-on', on);
    return () => {
      hl.delete('comment');
      hl.delete('comment-on');
    };
  }, [desk, threads, active, pending, version]); // eslint-disable-line react-hooks/exhaustive-deps

  /** How far down the desk a comment's first words are; null while the page isn't laid out. */
  function topOf(list: Unit[], places: { paragraph: number; start: number; end: number }[]): number | null {
    if (!desk) return null;
    const base = desk.getBoundingClientRect().top - desk.scrollTop;
    let otherwise: number | null = null;
    for (const { paragraph, start, end } of places.slice(0, 1)) {
      for (const u of list) {
        if (u.paragraph !== paragraph) continue;
        const box = rangeIn(u.el, start, Math.max(end, start + 1))?.getClientRects()[0] ?? u.el.getBoundingClientRect();
        otherwise ??= box.top - base;
        // On two pages, the one its words can be seen on.
        const page = u.el.closest('.page-body')?.getBoundingClientRect();
        if (!page || (box.top >= page.top - 2 && box.top < page.bottom - 2)) return box.top - base;
      }
    }
    return otherwise;
  }

  // Each card level with its words. Set on the cards themselves, so nothing is drawn again as the page is typed in.
  const arrange = useRef(() => {});
  arrange.current = () => {
    const cards = [...(layer.current?.querySelectorAll<HTMLElement>('[data-comment]') ?? [])];
    if (narrow || !desk) {
      for (const el of cards) el.style.removeProperty('translate');
      return;
    }
    const list = unitsRef.current();
    const items = cards
      .flatMap((el) => {
        const id = el.dataset.comment!;
        const places = id === NEW ? pending && placesOf(pending.at) : threads.find((t) => t.comment.id === id)?.places;
        const want = places ? topOf(list, places) : null;
        el.style.visibility = want === null ? 'hidden' : '';
        return want === null ? [] : [{ el, id, want: want - 10, top: 0, height: el.offsetHeight }];
      })
      .sort((a, b) => a.want - b.want);
    if (items.length === 0) return;
    const pivot = Math.max(0, items.findIndex((i) => i.id === (pending ? NEW : active)));
    const down = (from: number) => {
      for (let i = from; i < items.length; i++) {
        const above = items[i - 1];
        items[i]!.top = Math.max(items[i]!.want, above ? above.top + above.height + GAP : 0);
      }
    };
    items[pivot]!.top = Math.max(0, items[pivot]!.want);
    down(pivot + 1);
    for (let i = pivot - 1; i >= 0; i--) items[i]!.top = Math.min(items[i]!.want, items[i + 1]!.top - items[i]!.height - GAP);
    // No room above for those that made way: down from the top of the desk after all.
    if (items[0]!.top < 0) down(0);
    for (const { el, top } of items) {
      const placed = el.style.translate !== '';
      // A new card is there from the start; only one already beside the page glides to a new place.
      if (!placed) el.style.transition = 'none';
      el.style.translate = `0 ${Math.round(top)}px`;
      if (placed) continue;
      void el.offsetWidth;
      el.style.transition = '';
    }
  };
  useLayoutEffect(() => arrange.current(), [desk, threads, active, pending, version, narrow, left]);
  // Again as a card grows (a reply being written), the text is typed in, or the pages come to rest after rising in.
  const count = threads.length + (pending ? 1 : 0);
  useEffect(() => {
    if (!desk) return;
    const again = () => arrange.current();
    const ro = new ResizeObserver(again);
    for (const el of layer.current?.querySelectorAll('[data-comment]') ?? []) ro.observe(el);
    const pages = desk.querySelector('.paged, .editor-sheet');
    if (pages) ro.observe(pages);
    const landed = (e: AnimationEvent) => !layer.current?.contains(e.target as Node) && again();
    desk.addEventListener('animationend', landed);
    return () => {
      ro.disconnect();
      desk.removeEventListener('animationend', landed);
    };
  }, [desk, count, narrow, version]);

  /** What is selected on the pages, if anything is. */
  function selected(): Range | null {
    const sel = getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    return desk?.contains(range.commonAncestorContainer) && !layer.current?.contains(range.commonAncestorContainer) ? range : null;
  }

  // Words selected: the button to comment on them, at the page's edge beside the last of them.
  useEffect(() => {
    if (!desk) return;
    let pressed = false;
    const look = () => {
      if (pressed) return;
      const range = selected();
      const box = range && stretchOf(range, unitsRef.current()) ? [...range.getClientRects()].filter((r) => r.width > 0).at(-1) : null;
      const node = range?.endContainer;
      const from = node instanceof Element ? node : node?.parentElement;
      const page = (from?.closest('.doc-page, .editor-sheet') ?? desk.querySelector('.doc-page, .editor-sheet'))?.getBoundingClientRect();
      if (!box || !page) return setOffer(null);
      const d = desk.getBoundingClientRect();
      setOffer({ left: Math.min(page.right - d.left, desk.clientWidth - 24), top: box.top + box.height / 2 - d.top + desk.scrollTop });
    };
    // Not while the selection is being dragged out.
    const down = (e: PointerEvent) => {
      if (layer.current?.contains(e.target as Node)) return;
      pressed = e.pointerType === 'mouse';
      if (pressed) setOffer(null);
    };
    const up = () => {
      if (!pressed) return;
      pressed = false;
      // The browser lets go of a selection that was clicked on only after this.
      window.setTimeout(look);
    };
    document.addEventListener('selectionchange', look);
    desk.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      document.removeEventListener('selectionchange', look);
      desk.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [desk]); // eslint-disable-line react-hooks/exhaustive-deps

  function start(range: Range | null) {
    if (!range) return;
    const own = range.cloneRange();
    settle?.();
    const at = stretchOf(own, unitsRef.current());
    if (!at) return;
    setOffer(null);
    setActive(null);
    onPending({ at, range: own });
  }
  // Written under the page in a narrow window: that part brought up.
  useEffect(() => {
    if (pending && narrow) layer.current?.querySelector(`[data-comment="${NEW}"]`)?.scrollIntoView({ block: 'center', behavior: glide() });
  }, [pending, narrow]);
  const shortcut = useRef(() => {});
  shortcut.current = () => start(selected() ?? word?.() ?? null);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !e.altKey || e.shiftKey || e.code !== 'KeyM') return;
      e.preventDefault();
      shortcut.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // A click on tinted words opens their comment; one anywhere else on the page closes the one open.
  const pick = useRef((_e: MouseEvent) => {});
  pick.current = (e) => {
    const target = e.target as Element;
    if (layer.current?.contains(target) || !getSelection()?.isCollapsed) return;
    const page = target.closest('.page-slot, .editor-sheet');
    const list = unitsRef.current().filter((u) => page?.contains(u.el));
    const hits = threads
      .filter((t) => !t.comment.resolved && rangesOf(list, t.places).some((r) => [...r.getClientRects()].some((b) => e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom)))
      // One inside another: the shorter.
      .sort((a, b) => a.places.reduce((n, p) => n + p.end - p.start, 0) - b.places.reduce((n, p) => n + p.end - p.start, 0));
    const id = hits[0]?.comment.id ?? null;
    setActive(id);
    if (id && narrow) layer.current?.querySelector(`[data-comment="${id}"]`)?.scrollIntoView({ block: 'center', behavior: glide() });
  };
  useEffect(() => {
    if (!desk) return;
    const onClick = (e: MouseEvent) => pick.current(e);
    desk.addEventListener('click', onClick);
    return () => desk.removeEventListener('click', onClick);
  }, [desk]);

  /** Takes the page to a comment's words, from the list under it. */
  function show(places: { paragraph: number; start: number; end: number }[]) {
    rangesOf(unitsRef.current(), places)[0]?.startContainer.parentElement?.scrollIntoView({ block: 'center', behavior: glide() });
  }

  const by = settings.author.trim();
  const note = (text: string, author: string): CommentNote => ({ author, initials: initialsOf(author), date: localStamp(new Date()), text });
  const signed = (author: string) => author !== settings.author && update({ author });

  function add(text: string, author: string) {
    if (!pending) return;
    signed(author);
    settle?.();
    // Where the words have got to, if the text around them was changed meanwhile.
    const { from, to } = stretchOf(pending.range, unitsRef.current()) ?? pending.at;
    onEdit((ps, id) => {
      setActive(id);
      return addComment(ps, { id, ...note(text, author) }, from, to);
    });
    getSelection()?.removeAllRanges();
    finish();
  }
  /** Done writing: in a narrow window, back up to the words, from the list under the page. */
  function finish() {
    if (pending && narrow) show(placesOf(pending.at));
    onPending(null);
  }
  const change = (id: string, how: (c: Comment) => Comment | null) => onEdit((ps) => editComment(ps, id, how));

  const quote = (places: { paragraph: number; start: number; end: number }[]) => {
    const words = places.map((p) => paragraphs[p.paragraph]?.text.slice(p.start, p.end)).join(' ').replace(/\s+/g, ' ').trim();
    return words.length > 90 ? `${words.slice(0, 88).trimEnd()}…` : words;
  };
  const draft = pending && (
    <article key={NEW} className="comment on" data-comment={NEW} aria-label="New comment">
      {narrow && <span className="comment-quote">“{quote(placesOf(pending.at))}”</span>}
      <Field label="Comment" action="Comment" author={by} autoFocus onSave={add} onCancel={finish} />
    </article>
  );

  return (
    <div className={narrow ? 'comments under' : 'comments'} ref={layer} style={narrow ? undefined : { left, width: CARD }}>
      {offer && !pending && (
        <button
          type="button"
          className="comment-offer"
          style={narrow ? { left: offer.left, top: offer.top } : { left: offer.left - left, top: offer.top }}
          aria-label="Comment on the selected words"
          title="Comment (Ctrl+Alt+M)"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => start(selected())}
        >
          <MessageSquarePlus size={16} strokeWidth={1.7} aria-hidden="true" />
        </button>
      )}
      {narrow && count > 0 && <h2 className="comments-head">{threads.length ? plural(threads.length, 'comment') : 'Comments'}</h2>}
      {narrow && draft}
      {threads.map(({ comment, places }) => (
        <Thread
          key={comment.id}
          comment={comment}
          quote={narrow ? quote(places) : null}
          onQuote={() => show(places)}
          on={active === comment.id}
          onOpen={() => setActive(comment.id)}
          author={by}
          onReply={(text, author) => {
            signed(author);
            change(comment.id, (c) => ({ ...c, replies: [...(c.replies ?? []), note(text, author)] }));
          }}
          onChange={(how) => change(comment.id, how)}
        />
      ))}
      {!narrow && draft}
    </div>
  );
}

const NEW = 'new';
const glide = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/** One comment with its replies. Open, it can be answered, resolved or deleted; resolved and closed, it is one line. */
function Thread({
  comment,
  quote,
  onQuote,
  on,
  onOpen,
  author,
  onReply,
  onChange,
}: {
  comment: Comment;
  quote: string | null;
  onQuote: () => void;
  on: boolean;
  onOpen: () => void;
  author: string;
  onReply: (text: string, author: string) => void;
  onChange: (how: (c: Comment) => Comment | null) => void;
}) {
  const replies = comment.replies ?? [];
  // What is being changed or asked about: the comment (0) or a reply (1 on).
  const [editing, setEditing] = useState<number | null>(null);
  const [asking, setAsking] = useState<number | null>(null);
  useEffect(() => {
    if (!on) setAsking(null);
  }, [on]);
  const folded = comment.resolved && !on;

  const notes: CommentNote[] = [comment, ...replies];
  const setNote = (i: number, text: string) =>
    onChange((c) => (i === 0 ? { ...c, text } : { ...c, replies: c.replies?.map((r, k) => (k === i - 1 ? { ...r, text } : r)) }));
  const remove = (i: number) => {
    setAsking(null);
    onChange((c) => {
      if (i === 0) return null;
      const { replies: was = [], ...rest } = c;
      const left = was.filter((_, k) => k !== i - 1);
      return left.length ? { ...rest, replies: left } : rest;
    });
  };

  return (
    <article
      className={['comment', on && 'on', comment.resolved && 'resolved'].filter(Boolean).join(' ')}
      data-comment={comment.id}
      tabIndex={0}
      aria-label={`Comment by ${comment.author || 'someone unnamed'}${comment.resolved ? ', resolved' : ''}`}
      onFocus={onOpen}
      onClick={onOpen}
    >
      {quote && (
        <button type="button" className="comment-quote" onClick={onQuote} title="Go to these words">
          “{quote}”
        </button>
      )}
      {folded ? (
        <p className="comment-folded">
          <Check size={14} strokeWidth={2} aria-hidden="true" />
          <span>
            <b>{comment.author}</b> {comment.text}
          </span>
        </p>
      ) : (
        notes.map((n, i) => (
          <div key={i} className={i ? 'comment-note reply' : 'comment-note'}>
            <div className="comment-by">
              <b>{n.author || 'Unnamed'}</b>
              <time dateTime={n.date}>{when(n.date)}</time>
              {on && editing !== i && (
                <span className="comment-tools">
                  {i === 0 && (
                    <Tool
                      label={comment.resolved ? 'Reopen' : 'Resolve'}
                      onClick={() =>
                        onChange((c) => {
                          const { resolved, ...rest } = c;
                          return resolved ? rest : { ...rest, resolved: true };
                        })
                      }
                    >
                      {comment.resolved ? <RotateCcw /> : <Check />}
                    </Tool>
                  )}
                  {author && n.author === author && (
                    <Tool label="Edit" onClick={() => setEditing(i)}>
                      <Pencil />
                    </Tool>
                  )}
                  <Tool label={i ? 'Delete this reply' : 'Delete'} onClick={() => setAsking(i)}>
                    <Trash2 />
                  </Tool>
                </span>
              )}
            </div>
            {editing === i ? (
              <Field
                label={i ? 'Reply' : 'Comment'}
                action="Save"
                initial={n.text}
                author={author}
                autoFocus
                onSave={(text) => {
                  setNote(i, text);
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            ) : (
              <p className="comment-text">{n.text}</p>
            )}
            {asking === i && (
              <div className="comment-ask">
                <span>{i ? 'Delete this reply?' : replies.length ? 'Delete this and its replies?' : 'Delete this comment?'}</span>
                <button type="button" className="btn small ghost" onClick={() => setAsking(null)}>
                  Keep
                </button>
                <button type="button" className="btn small danger" onClick={() => remove(i)} autoFocus>
                  Delete
                </button>
              </div>
            )}
          </div>
        ))
      )}
      {on && !comment.resolved && editing === null && <Field key={replies.length} label="Reply" action="Reply" author={author} onSave={onReply} />}
    </article>
  );
}

function Tool({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}

/** A box to write in. The buttons come once there is something to save; the first time, so does a box for the writer's name. */
function Field({
  label,
  action,
  initial = '',
  author,
  autoFocus = false,
  onSave,
  onCancel,
}: {
  label: string;
  action: string;
  initial?: string;
  author: string;
  autoFocus?: boolean;
  onSave: (text: string, author: string) => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState(initial);
  const [name, setName] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  // Without the page scrolling to it: it is put beside its words a moment later.
  useLayoutEffect(() => {
    if (!autoFocus || !box.current) return;
    box.current.focus({ preventScroll: true });
    box.current.setSelectionRange(initial.length, initial.length);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const by = author || name.trim();
  const ready = text.trim() !== '' && by !== '';
  const save = () => ready && onSave(text.trim(), by);
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape' && onCancel && text.trim() === initial.trim()) {
      e.preventDefault();
      onCancel();
    }
  }
  return (
    <div className="comment-field" onKeyDown={onKey}>
      <textarea ref={box} rows={1} value={text} placeholder={label} aria-label={label} onChange={(e) => setText(e.target.value)} />
      {!author && text.trim() !== '' && (
        <label className="field">
          Your name
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          <span className="field-hint">Shown on your comments, in Word too.</span>
        </label>
      )}
      {(onCancel || text.trim() !== '') && (
        <div className="comment-acts">
          <button type="button" className="btn small ghost" onClick={() => (onCancel ? onCancel() : setText(''))}>
            Cancel
          </button>
          <button type="button" className="btn small primary" disabled={!ready} onClick={save}>
            {action}
          </button>
        </div>
      )}
    </div>
  );
}
