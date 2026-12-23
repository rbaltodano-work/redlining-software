// The draft compared against, in Compare, on the stage with the draft rather than in the bar (owner,
// 2026-12-18). In Compare it is a thumbnail to the left of the page, scrolled in step with the page, which opens it
// side by side, with its name under it (owner, 2026-12-23); on a phone it is a pill, "vs" and the name. Any earlier
// draft can be picked from the name; with only one earlier draft it just says which.
import type { Block } from '@redline/diff-core';
import { ChevronDown, Minimize2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Draft, Project, ProjectDraft } from '../../model.ts';
import { DraftMenu, popupMs } from '../DraftPage.tsx';
import { PX_PER_PT, PagedDocument, blockTops, markCurrent } from '../Pages.tsx';
import { RevealContext } from '../RedlineView.tsx';
import { shortName } from '../TimelinePage.tsx';
import { formatCount, titleCase } from '../ui.tsx';
import { sideItems } from '../Viewers.tsx';
import { FOCUS_LINE, across, pairUp, type Pair } from '../inStep.ts';

/**
 * The draft compared against, small, beside the page: a click opens it side by side. It is the size of one page, a window
 * on its pages as side by side draws them, marks and all, which go by as the draft on the desk is scrolled, the same text
 * at the same height in both (owner, 2026-12-23). `children`: its name.
 */
export function AgainstThumb({
  draft,
  blocks,
  desk,
  paged,
  current,
  onOpen,
  children,
}: {
  draft: Draft;
  blocks: Block[];
  /** The scroller of the draft it is beside. */
  desk: RefObject<HTMLDivElement | null>;
  /** Changes when that draft's pages are laid out anew. */
  paged: number;
  /** The change being reviewed, marked here too. */
  current: number | null;
  onOpen: () => void;
  children: ReactNode;
}) {
  const { widthPt, heightPt } = draft.layout.page;
  const items = useMemo(() => sideItems(blocks, 'original'), [blocks]);
  const view = useRef<HTMLDivElement>(null);
  const roll = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [laid, setLaid] = useState(0);
  useLayoutEffect(() => {
    const el = view.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / (widthPt * PX_PER_PT));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [widthPt]);

  // Before paint, as in side by side, so it opens where the reader is.
  useLayoutEffect(() => {
    const from = desk.current;
    const pages = roll.current;
    if (!from || !pages || !laid || !paged) return;
    const tall = pages.offsetHeight;
    const pairs: Pair[] = pairUp(blocks, [blockTops(pages), blockTops(from)], [tall, from.scrollHeight]);
    const follow = () => {
      const h = view.current?.clientHeight ?? 0;
      // Where the whole screen scrolls instead (1000px and under), the thumbnail goes by with it, on its first page.
      const still = from.scrollHeight - from.clientHeight < 2;
      const y = still ? 0 : across(pairs, 1, from.scrollTop + from.clientHeight * FOCUS_LINE) - h * FOCUS_LINE;
      // Moved, not scrolled: a scroller goes by whole pixels, and one of these is several of the desk's.
      pages.style.translate = `0 ${-Math.max(0, Math.min(tall - h, y))}px`;
    };
    follow();
    from.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      from.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [desk, blocks, paged, laid]);
  useLayoutEffect(() => {
    if (roll.current) markCurrent(roll.current, current);
  }, [current, laid]);

  return (
    <>
      <button
        type="button"
        className="against-thumb"
        style={{ aspectRatio: `${widthPt} / ${heightPt}` }}
        onClick={onOpen}
        // The wheel over it scrolls the draft it follows.
        onWheel={(e) => !e.ctrlKey && desk.current?.scrollBy({ top: e.deltaY, behavior: 'instant' })}
        aria-label="Open the draft compared with side by side"
        title="Side by side"
      >
        <div className="against-view" ref={view} aria-hidden="true" inert>
          <div className="against-roll" ref={roll}>
            <RevealContext.Provider value={null}>
              {scale > 0 && <PagedDocument items={items} layout={draft.layout} scale={scale} onPaged={() => setLaid((n) => n + 1)} />}
            </RevealContext.Provider>
          </div>
        </div>
      </button>
      {children}
    </>
  );
}

/** Over the same draft's pages in side by side: its name at their head, and at the top right, staying there as they
 * scroll, the button that makes it small again. It comes up with the pointer on the draft. */
export function AgainstOpen({ onCollapse, children }: { onCollapse: () => void; children: ReactNode }) {
  return (
    <>
      <div className="against-head">{children}</div>
      <div className="against-tools">
        <button type="button" className="icon-btn draft-more against-collapse" onClick={onCollapse} aria-label="Make this draft small again" title="Make small (Esc)">
          <Minimize2 size={15} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

export type AgainstLook = 'pill' | 'name';

export function AgainstPicker({
  look = 'pill',
  project,
  subject,
  against,
  onAgainst,
}: {
  look?: AgainstLook;
  project: Project;
  subject: ProjectDraft;
  against: ProjectDraft;
  onAgainst: (id: number) => void;
}) {
  const earlier = project.drafts.slice(0, project.drafts.indexOf(subject));
  const btn = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<'open' | 'leaving' | null>(null);
  // The draft picked is compared with once the menu has gone: the page is drawn anew for it, and would take the menu with
  // it before it could leave.
  const picked = useRef<number | null>(null);
  const pick = useRef(onAgainst);
  pick.current = onAgainst;
  useEffect(() => {
    if (menu !== 'leaving') return;
    const t = window.setTimeout(() => {
      setMenu(null);
      if (picked.current !== null) pick.current(picked.current);
      picked.current = null;
    }, popupMs());
    return () => window.clearTimeout(t);
  }, [menu]);
  const close = () => setMenu((m) => (m === 'open' ? 'leaving' : m));
  // Under the thumbnail as under a page on the Table.
  const name = (d: ProjectDraft) => d.label ?? (look === 'name' ? shortName(d.name, project.name) : titleCase(shortName(d.name, project.name)));
  const chevron = earlier.length > 1 && <ChevronDown size={14} strokeWidth={1.7} aria-hidden="true" />;

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={[look === 'pill' ? 'ws-against' : 'against-name', menu === 'open' && 'on'].filter(Boolean).join(' ')}
        aria-haspopup="listbox"
        aria-expanded={menu === 'open'}
        aria-label={`Compared against ${name(against)}. Choose another draft`}
        onClick={() => (menu === 'open' ? close() : setMenu('open'))}
        disabled={earlier.length < 2}
      >
        {look === 'pill' ? (
          <>
            <span className="ws-against-vs">vs</span>
            {name(against)}
            {chevron}
          </>
        ) : (
          <span className="tb-name">
            <span className="tb-number">{formatCount(project.drafts.indexOf(against) + 1)}</span>
            <span className="tb-name-text" title={against.name}>
              {name(against)}
            </span>
            {chevron}
          </span>
        )}
      </button>
      {menu && (
        <DraftMenu
          anchor={btn}
          place={look === 'name' ? 'start' : 'below'}
          leaving={menu === 'leaving'}
          label="Compared"
          name="Compare against"
          choices={{
            drafts: earlier,
            otherId: null,
            numberOf: (d) => project.drafts.indexOf(d) + 1,
            nameOf: (d) => d.label ?? shortName(d.name, project.name),
            onChoose: () => {},
            onPoint: () => {},
          }}
          current={against.id}
          onChoose={(d) => {
            picked.current = d.id;
            close();
          }}
          onClose={(refocus) => {
            close();
            if (refocus) btn.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}
