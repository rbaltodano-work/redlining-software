// A draft on the Compare page, as a page: blank with a dashed edge while empty, then the draft's real first page
// (its own size, margins and font, scaled down) once chosen. On Compare, these pages fly into the review screen
// (pageFlight.ts), so each is drawn exactly like a page there.
import { FileText, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Draft, Slot } from '../model.ts';
import { PX_PER_PT, docVars } from './Pages.tsx';
import { plural } from './ui.tsx';

/** A4, for a blank page. */
const BLANK = { widthPt: 595.3, heightPt: 841.9 };
/** Paragraphs drawn on the preview: more than fit a first page. */
const PREVIEW_PARAGRAPHS = 40;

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
}: {
  slot: Slot;
  draft: Draft | null;
  /** The page to fill next: it breathes, gently. */
  next: boolean;
  onFile: (f: File) => void;
  onClear: () => void;
}) {
  const [over, setOver] = useState(false);
  const { label, hint } = SLOT_LABEL[slot];
  const page = draft?.layout.page ?? BLANK;
  const ratio = page.widthPt / page.heightPt;

  return (
    <div className="draft-page-slot">
      <label
        className={['draft-page', draft ? 'filled' : 'empty', over && 'over', next && 'next'].filter(Boolean).join(' ')}
        style={{ aspectRatio: String(ratio) }}
        data-slot={slot}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          // One file dropped on a page goes on that page; several go to the card, which fills both.
          setOver(false);
          if (e.dataTransfer.files.length !== 1) return;
          e.preventDefault();
          e.stopPropagation();
          const f = e.dataTransfer.files[0];
          if (f) onFile(f);
        }}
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
        {draft ? (
          <PageSheet key={draft.name + draft.doc.paragraphs.length} draft={draft} />
        ) : (
          <span className="draft-page-empty">
            <span className="draft-page-cta">
              <FileText size={28} strokeWidth={1.5} aria-hidden="true" />
              <b>Click to Upload Document</b>
              <span className="draft-page-types">.docx</span>
            </span>
          </span>
        )}
      </label>
      <div className="draft-page-caption">
        {draft ? (
          <>
            <span className="mini-tag">{label}</span>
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

/** The draft's first page at full size, scaled to the preview's width. */
export function PageSheet({ draft }: { draft: Draft }) {
  const box = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0);
  const { page } = draft.layout;
  const w = page.widthPt * PX_PER_PT;
  const h = page.heightPt * PX_PER_PT;
  const m = page.marginPt;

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
            {draft.doc.paragraphs.slice(0, PREVIEW_PARAGRAPHS).map((p, i) => (
              <span key={i} className="doc-p" style={{ '--i': Math.min(i, 14) } as CSSProperties}>
                {p.text || ' '}
              </span>
            ))}
          </span>
        </span>
      )}
    </span>
  );
}
