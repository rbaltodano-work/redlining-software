// A draft on the Compare page, as a page: blank with a dashed edge while empty, then the draft's real first page
// (its own size, margins and font, scaled down) once chosen. On Compare, these pages fly into the review screen
// (pageFlight.ts), so each is drawn exactly like a page there. Comparing drafts already in a project, a page is
// chosen from the project's drafts instead (DraftMenu): clicking it opens the list.
import { Check, FileText, Files, X } from 'lucide-react';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { formatDay, isProjectDraft, type Draft, type ProjectDraft, type Slot } from '../model.ts';
import { PX_PER_PT, docVars } from './Pages.tsx';
import { Styled } from './RedlineView.tsx';
import { plural } from './ui.tsx';

/** A4, for a blank page. */
const BLANK = { widthPt: 595.3, heightPt: 841.9 };
/** Paragraphs drawn on the preview at most. */
const PREVIEW_PARAGRAPHS = 40;
/** The narrowest a line of text runs, in widths of its font size for each character: about 0.45 in an ordinary font. */
const NARROWEST = 0.28;

/** The paragraphs that can show on a draft's first page. Every thumbnail is drawn whole, so those past its foot would be
 * laid out for nothing, for every draft in a project. Reckoned from their length, on the low side: never one too few. */
export function onFirstPage({ doc, layout }: Pick<Draft, 'doc' | 'layout'>) {
  const { page, font, spacing } = layout;
  const width = page.widthPt - page.marginPt.left - page.marginPt.right;
  const height = page.heightPt - page.marginPt.top - page.marginPt.bottom;
  const size = font.sizePt ?? 12;
  const line = spacing.lineExactPt ?? size * (spacing.lineMultiple ?? 1);
  let used = 0;
  let n = 0;
  for (const p of doc.paragraphs) {
    if (used > height || n === PREVIEW_PARAGRAPHS) break;
    const smallest = Math.min(size, ...(p.runs ?? []).map((r) => r.sizePt ?? size));
    used += Math.max(1, Math.ceil((p.text.length * smallest * NARROWEST) / width)) * line + (spacing.afterPt ?? 0);
    n++;
  }
  return doc.paragraphs.slice(0, n);
}

export const SLOT_LABEL: Record<Slot, { label: string; hint: string }> = {
  original: { label: 'Original', hint: 'The earlier version' },
  revised: { label: 'Revised', hint: 'The later version' },
};

export function DraftPage({
  slot,
  draft,
  next,
  onFile,
  onClear,
  landing = false,
  number,
  choices,
}: {
  slot: Slot;
  draft: Draft | null;
  /** The page to fill next: it breathes, gently. */
  next: boolean;
  onFile: (f: File) => void;
  onClear: () => void;
  /** Flown in (Compare Existing's timeline): it doesn't play its own entrance. */
  landing?: boolean;
  /** Which draft this is in its project ("Draft 3" on its tag); without one, the tag says Original or Revised. */
  number?: number;
  /** Comparing drafts already in a project: the page picks one of them (from a menu) rather than a file. */
  choices?: DraftChoices;
}) {
  const [over, setOver] = useState(false);
  const [menu, setMenu] = useState<'open' | 'leaving' | null>(null);
  const pageRef = useRef<HTMLElement | null>(null);
  const { label, hint } = SLOT_LABEL[slot];
  const page = draft?.layout.page ?? BLANK;
  const ratio = page.widthPt / page.heightPt;

  const className = ['draft-page', draft ? 'filled' : 'empty', over && 'over', next && 'next', landing && draft && 'landing', menu === 'open' && 'open']
    .filter(Boolean)
    .join(' ');
  const dropProps = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: DragEvent) => {
      // One file dropped on a page goes on that page; several go to the card, which fills both.
      setOver(false);
      if (e.dataTransfer.files.length !== 1) return;
      e.preventDefault();
      e.stopPropagation();
      const f = e.dataTransfer.files[0];
      if (f) onFile(f);
    },
  };
  const face: ReactNode = draft ? (
    <PageSheet key={draft.name + draft.doc.paragraphs.length} draft={draft} />
  ) : (
    <span className="draft-page-empty">
      <span className="draft-page-cta">
        {choices ? <Files size={28} strokeWidth={1.5} aria-hidden="true" /> : <FileText size={28} strokeWidth={1.5} aria-hidden="true" />}
        <b>{choices ? 'Choose a Draft' : 'Click to Upload Document'}</b>
        <span className="draft-page-types">{choices ? 'or pick a dot below' : '.docx'}</span>
      </span>
    </span>
  );

  function closeMenu() {
    setMenu((m) => (m === 'open' ? 'leaving' : m));
    choices?.onPoint(null);
  }
  useEffect(() => {
    if (menu !== 'leaving') return;
    const t = window.setTimeout(() => setMenu(null), popupMs());
    return () => window.clearTimeout(t);
  }, [menu]);

  return (
    <div className="draft-page-slot">
      {choices ? (
        <button
          type="button"
          ref={(el) => {
            pageRef.current = el;
          }}
          className={className}
          style={{ aspectRatio: String(ratio) }}
          data-slot={slot}
          aria-haspopup="listbox"
          aria-expanded={menu === 'open'}
          aria-label={draft ? `${label}: ${draft.name}. Choose another draft` : `Choose the ${label.toLowerCase()} draft`}
          onClick={() => (menu === 'open' ? closeMenu() : setMenu('open'))}
          {...dropProps}
        >
          {face}
        </button>
      ) : (
        <label
          ref={(el) => {
            pageRef.current = el;
          }}
          className={className}
          style={{ aspectRatio: String(ratio) }}
          data-slot={slot}
          {...dropProps}
        >
          <input
            type="file"
            className="sr-only"
            aria-label={`Choose the ${label.toLowerCase()} draft`}
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = ''; // so choosing the same file again reloads it
            }}
          />
          {face}
        </label>
      )}
      {choices && menu && (
        <DraftMenu
          anchor={pageRef}
          leaving={menu === 'leaving'}
          label={label}
          choices={choices}
          current={draft && isProjectDraft(draft) ? draft.id : null}
          onChoose={(d) => {
            // Chosen first, so the timeline can tell a pick from the pointing just ending.
            choices.onChoose(d);
            closeMenu();
          }}
          onClose={(refocus) => {
            closeMenu();
            if (refocus) pageRef.current?.focus({ preventScroll: true });
          }}
        />
      )}
      <div className="draft-page-caption">
        {draft ? (
          <>
            <span className="draft-tag">{number ? `Draft ${number}` : label}</span>
            <span className="draft-page-name" title={`${draft.name} · ${plural(draft.doc.paragraphs.length, 'paragraph')}`}>
              {draft.name}
            </span>
            <button className="icon-btn draft-page-clear" onClick={onClear} aria-label={`Remove the ${label.toLowerCase()} draft`} title="Remove">
              <X size={16} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </>
        ) : (
          <span className="dim">
            <b className="draft-page-step">{label}</b> · {hint}
          </span>
        )}
      </div>
    </div>
  );
}

/** The draft's first page at full size, scaled to the preview's width. Drawn again only for another draft, not each time
 * the view it is on is: a project shows every draft's at once, some twice. */
export const PageSheet = memo(function PageSheet({ draft }: { draft: Draft }) {
  const box = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0);
  const { page } = draft.layout;
  const w = page.widthPt * PX_PER_PT;
  const h = page.heightPt * PX_PER_PT;
  const m = page.marginPt;
  const shown = useMemo(() => onFirstPage(draft), [draft]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / w);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);

  return (
    <span className="page-sheet-box" ref={box}>
      {scale > 0 && (
        <span className="page-sheet" style={{ width: w, height: h, transform: `scale(${scale})`, ...docVars(draft.layout) } as CSSProperties}>
          <span
            className="page-sheet-body"
            style={{ top: m.top * PX_PER_PT, left: m.left * PX_PER_PT, right: m.right * PX_PER_PT, bottom: m.bottom * PX_PER_PT }}
          >
            {shown.map((p, i) => (
              <span key={i} className="doc-p" style={{ '--i': Math.min(i, 14), textAlign: p.align } as CSSProperties}>
                {p.text ? <Styled part={p} /> : ' '}
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
});

/** A page's choice of the project's drafts. */
export interface DraftChoices {
  drafts: ProjectDraft[];
  /** The draft on the other page: listed, but it can't be chosen for this one too. */
  otherId: number | null;
  numberOf: (d: ProjectDraft) => number;
  /** Its name as the timeline under the pages gives it ("Draft 2", "Sample draft"). */
  nameOf: (d: ProjectDraft) => string;
  onChoose: (d: ProjectDraft) => void;
  /** The draft highlighted in the menu (pointed at or focused), or null: its dot on the timeline shows as pointed at. */
  onPoint: (d: ProjectDraft | null) => void;
}

/** The menu's in and out, from the token. */
export function popupMs(): number {
  const v = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t-popup'));
  return Number.isFinite(v) ? v : 200;
}

/**
 * The project's drafts, oldest first, in a menu over the middle of the page that opened it (one kind of thing, so no
 * icons): its name as on the timeline, its number (as on the page's tag, when the name doesn't say it) and date, a
 * check on the one on this page; the other page's draft is listed, dimmed, but can't be pointed at or chosen.
 * Arrows move, Enter picks, Escape or a click elsewhere closes. Also Edit's Compared with (place "under": under the
 * button that opened it, its right edges lined up).
 */
export function DraftMenu({
  anchor,
  leaving,
  label,
  choices,
  current,
  onChoose,
  onClose,
  place = 'page',
  name,
}: {
  anchor: RefObject<HTMLElement | null>;
  leaving: boolean;
  label: string;
  choices: DraftChoices;
  current: number | null;
  onChoose: (d: ProjectDraft) => void;
  onClose: (refocus: boolean) => void;
  /** `under`: under the button, right edges lined up; `below`: under it, centred on it. */
  place?: 'page' | 'under' | 'below';
  /** The list's accessible name, when not "Choose the original draft". */
  name?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  // Centred on the page, its top a little above the page's middle (or under the button); kept inside the window.
  useLayoutEffect(() => {
    const put = () => {
      const a = anchor.current?.getBoundingClientRect();
      const m = ref.current;
      if (!a || !m) return;
      const w = m.offsetWidth;
      const h = m.offsetHeight;
      const x = place === 'under' ? a.right - w : a.left + a.width / 2 - w / 2;
      const y = place === 'page' ? a.top + a.height * 0.42 : a.bottom + 6;
      const left = Math.min(Math.max(8, x), window.innerWidth - w - 8);
      const top = Math.min(Math.max(8, y), window.innerHeight - h - 8);
      setAt({ left, top });
    };
    put();
    window.addEventListener('resize', put);
    window.addEventListener('scroll', put, true);
    return () => {
      window.removeEventListener('resize', put);
      window.removeEventListener('scroll', put, true);
    };
  }, [anchor, place]);

  // Focus the draft on this page, or the first that can be chosen.
  useEffect(() => {
    const opts = options();
    (opts.find((o) => o.dataset.id === String(current)) ?? opts[0])?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A press outside closes it (one on the page itself toggles it, there).
  useEffect(() => {
    if (leaving) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || anchor.current?.contains(t)) return;
      onClose(false);
    };
    document.addEventListener('pointerdown', down, true);
    return () => document.removeEventListener('pointerdown', down, true);
  }, [leaving, anchor, onClose]);

  // Escape closes it wherever the focus is (first, so the page around doesn't take it as leaving).
  useEffect(() => {
    if (leaving) return;
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      onClose(true);
    };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, [leaving, onClose]);

  function options(): HTMLButtonElement[] {
    return Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('.select-option:not([aria-disabled="true"])') ?? []);
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const opts = options();
      const i = opts.indexOf(document.activeElement as HTMLButtonElement);
      const n = opts.length;
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'ArrowDown' ? (i + 1) % n : (i - 1 + n) % n;
      opts[to]?.focus();
    } else if (e.key === 'Tab') {
      onClose(false);
    }
  }

  return createPortal(
    <div
      ref={ref}
      className={['select-menu draft-menu', place === 'under' && 'under', leaving && 'leaving'].filter(Boolean).join(' ')}
      role="listbox"
      aria-label={name ?? `Choose the ${label.toLowerCase()} draft`}
      style={at ? { left: at.left, top: at.top } : { left: -9999, top: 0 }}
      onKeyDown={onKey}
      // A press on the list's own padding or a dimmed row keeps the focus where it is.
      onMouseDown={(e) => {
        if (!(e.target as Element).closest('.select-option:not(:disabled)')) e.preventDefault();
      }}
      // Off the list, the highlight falls back to the focused option, if any.
      onPointerLeave={() => {
        const id = (document.activeElement as HTMLElement | null)?.dataset?.id;
        choices.onPoint(choices.drafts.find((d) => String(d.id) === id) ?? null);
      }}
    >
      {choices.drafts.map((d) => {
        const other = d.id === choices.otherId;
        const chosen = d.id === current;
        const name = choices.nameOf(d);
        const number = `Draft ${choices.numberOf(d)}`;
        return (
          <button
            key={d.id}
            type="button"
            className={chosen ? 'select-option active' : 'select-option'}
            role="option"
            aria-selected={chosen}
            // The other page's draft is listed but inert: no highlight, no focus, no dot, no pick.
            disabled={other}
            aria-disabled={other || undefined}
            data-id={d.id}
            title={other ? undefined : d.name}
            // Pointing moves the focus too, so one row is highlighted.
            onPointerEnter={(e) => {
              e.currentTarget.focus({ preventScroll: true });
              choices.onPoint(d);
            }}
            onFocus={() => choices.onPoint(d)}
            onClick={() => {
              if (chosen) onClose(true);
              else onChoose(d);
            }}
          >
            <span className="select-option-text">
              {name}
              <span className="select-option-note">{name === number ? formatDay(d.date.iso) : `${number} · ${formatDay(d.date.iso)}`}</span>
            </span>
            {other && <span className="select-option-meta">On the other page</span>}
            {chosen && (
              <span className="select-option-check">
                <Check size={14} strokeWidth={2} aria-hidden="true" />
              </span>
            )}
          </button>
        );
      })}
    </div>,
    document.body,
  );
}
