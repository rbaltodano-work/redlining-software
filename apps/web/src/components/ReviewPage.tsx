// A project's Review tab. The changed sections are listed on the left (SectionList.tsx), one change open at a time. On
// the right, the revised draft marked up, with the original as a thumbnail to its left; or the two side by side. The primary
// button is always the next step: "Next change" while there are changes left, then "Add next draft". Clicking the
// thumbnail opens it side by side, beside the list; the button on it, or Escape, makes it small again (AgainstPicker.tsx).
// J and K step through from anywhere.
import { changesBySection, type Block } from '@redline/diff-core';
import { ChevronUp, FilePlus, ListChecks, PenLine } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DocView, Run } from '../model.ts';
import { PanelHead, READING_LINE, atTop, findAnchor, useLeave, type Anchor, type LensRef } from './SidePanel.tsx';
import { Notice, formatCount, plural } from './ui.tsx';
import type { EditComments } from './Comments.tsx';
import { ExportMenu } from './ExportMenu.tsx';
import { SectionRow, mostWords } from './SectionList.tsx';
import { SideBySideView, StackView, type Focus } from './Viewers.tsx';
import { blockTops } from './Pages.tsx';
import { RevealContext, revealDelay, type Reveal } from './RedlineView.tsx';
import { AgainstOpen, AgainstThumb, type AgainstLook } from './workspace/AgainstPicker.tsx';
import { useFlown } from './workspace/zoom.ts';
import { isPhone, showPageOnPhone, usePhone } from '../breakpoints.ts';
import { BarMenu } from './BarMenu.tsx';

/** The changes' entrance: after the pages are in, one change every STEP ms (closer together for many, so all are in
 * within SPAN), each drawn in on the page as its row appears in the list. */
const REVEAL_START = 500;
const REVEAL_START_FLOWN = 800;
const REVEAL_STEP = 60;
const REVEAL_SPAN = 3000;

export function ReviewPage({
  run,
  docView,
  onDocView,
  onSelect,
  onCompareNext,
  onNewDraft,
  resuming = false,
  handoff = null,
  back,
  lens,
  numbers,
  arriving = false,
  settled = false,
  picker,
  onComments,
}: {
  run: Run;
  docView: DocView;
  /** Changes the view; the app flies the pages between the two (pageFlight.ts), sooner if `quick`. Resolves once they have
   * landed; null if they didn't fly. */
  onDocView: (v: DocView, quick?: boolean) => Promise<void> | null;
  /** Opens a change: it becomes the current one and counts as reviewed. */
  onSelect: (block: number) => void;
  /** Starts a new comparison with this revised draft as the original. */
  onCompareNext: () => void;
  /** Opens the editor on the revised draft, to write the next draft by changing it, where the reader is. */
  onNewDraft: (at: Anchor | null) => void;
  /** A new draft from this one is already under way in the editor: the button carries on with it. */
  resuming?: boolean;
  /** Back from Edit (the same screen in its other mode): open where the editor was, with no entrance of its own. */
  handoff?: Anchor | null;
  /** Where the button above the title goes: the screen Review was opened from. */
  back?: { label: string; onBack: () => void };
  /** On the Desk (Workspace): the top bar goes back and switches lens, through this, so the panel shows neither and
   * the floating button is left out. */
  lens?: LensRef;
  /** The two drafts' numbers in their project, for the panel's "Draft 4 · Compared with Draft 3". */
  numbers?: { original: number; revised: number };
  /** Pages are flying in (between the thumbnail and side by side): the drafts don't glide anywhere until they land, so
   * they land on pages that stay put. */
  arriving?: boolean;
  /** Another pair picked while comparing: the thumbnail is out already, so it doesn't come out from under the page again. */
  settled?: boolean;
  /** The name of the draft compared against, from which another can be picked. */
  picker: (look: AgainstLook) => ReactNode;
  /** Changes the revised draft's comments. */
  onComments: EditComments;
}) {
  const { redline, original, revised } = run;
  const sections = useMemo(() => changesBySection(redline), [redline]);
  const summaries = useMemo(() => sections.flatMap((s) => s.changes), [sections]);
  const most = useMemo(() => mostWords(sections), [sections]);
  const seen = useMemo(() => new Set(run.seen), [run.seen]);
  // Flagged in Triage, to read properly here.
  const flags = useMemo(() => new Map((run.triage ?? []).filter((m) => m.mark === 'flag').map((m) => [m.block, m])), [run.triage]);
  // Opened by the pages flying in (from Compare): the changes start drawing a little later.
  const zoomed = useFlown();
  const [flown] = useState(arriving || zoomed);
  // Pages have flown in, at opening or apart into side by side: from then on the screen and its pages skip their own
  // entrance, so it neither plays under the copies (moving where they land) nor replays once they have. Set during
  // render, so the side-by-side pages are drawn without it from the first frame.
  const [flewIn, setFlewIn] = useState(arriving || zoomed);
  if (arriving && !flewIn) setFlewIn(true);
  // Opening, the thumbnail comes out from under the page (workspace.css `.comes`), or from the Record's pile, flying in with
  // the page (`.lands`, zoom.ts outOfPile); not again when made small from side by side.
  const [paired] = useState(() => document.documentElement.classList.contains('ws-zoom-pair'));
  const [comes, setComes] = useState<'comes' | 'lands' | null>(() => (settled ? null : paired ? 'lands' : 'comes'));
  // Switched to from Edit: nothing moves but the panel (app.css .review.quiet), and the changes are already drawn.
  const [quiet] = useState(() => handoff !== null);
  const [t0] = useState(() => performance.now());
  // Kept across recomputes of the reveal, so marks already drawn don't play again.
  const [started] = useState(() => new WeakMap<Block, Map<string, number>>());
  const [last] = useState(() => ({ at: 0 }));
  const reveal = useMemo<Reveal>(() => {
    const start = flown ? REVEAL_START_FLOWN : REVEAL_START;
    const step = Math.min(REVEAL_STEP, REVEAL_SPAN / Math.max(1, summaries.length));
    const delays = new Map(quiet ? [] : summaries.map((s, i) => [redline.blocks[s.block]!, start + i * step] as const));
    return { t0, delays, started, last };
  }, [t0, flown, quiet, summaries, redline, started, last]);
  // The revised draft's paragraphs, as blocks: where the reader is, handed to and from the editor.
  const paragraphs = useMemo(
    () =>
      redline.blocks.flatMap((b, block) =>
        b.kind === 'delete'
          ? []
          : [{ block, index: b.revisedIndex, text: b.kind === 'modify' ? b.segments.filter((g) => g.kind !== 'delete').map((g) => g.text).join('') : b.text }],
      ),
    [redline],
  );
  const paragraphOf = useMemo(() => new Map(paragraphs.map((p) => [p.block, p.index])), [paragraphs]);
  const comments = { paragraphs: run.revised.doc.paragraphs, paragraphOf, onEdit: onComments };
  const [focus, setFocus] = useState<Focus | null>(() => {
    if (handoff && paragraphs.length > 0) {
      const p = paragraphs[findAnchor(paragraphs.map((q) => q.text), handoff)]!;
      return { block: p.block, nonce: 0, instant: true, offset: handoff.offset, top: handoff.top, found: handoff.found };
    }
    // Both pages flying in, it opens there at once: a glide would carry the page away from where the other is landing.
    const at = run.at ?? (paired ? summaries[0]?.block : undefined);
    return at === undefined ? null : { block: at, nonce: 0, instant: paired };
  });

  const reviewed = summaries.filter((s) => seen.has(s.block)).length;
  const allReviewed = summaries.length > 0 && reviewed === summaries.length;

  function open(block: number, scroll = true) {
    onSelect(block);
    if (scroll) setFocus((f) => ({ block, nonce: (f?.nonce ?? 0) + 1 }));
  }

  // A fresh comparison opens on its first change, so the reviewer starts reading at once.
  const first = summaries[0];
  const held = useRef(false);
  useEffect(() => {
    if (run.at === null && first) {
      held.current = arriving;
      open(first.block, !arriving && !quiet && !paired);
    }
  }, [run.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Once the pages have landed, glide to the first change.
  useEffect(() => {
    if (arriving || !held.current || run.at === null) return;
    held.current = false;
    const block = run.at;
    setFocus((f) => ({ block, nonce: (f?.nonce ?? 0) + 1 }));
  }, [arriving]); // eslint-disable-line react-hooks/exhaustive-deps

  const index = summaries.findIndex((s) => s.block === run.at);
  const firstUnseen = summaries.find((s) => !seen.has(s.block));
  // After the last change in the list, "next" goes back to the first one not yet seen.
  const nextChange = index >= 0 && index < summaries.length - 1 ? summaries[index + 1] : index < 0 ? summaries[0] : firstUnseen;
  const prevChange = index > 0 ? summaries[index - 1] : undefined;

  // The paragraph at the reading line of the revised draft's desk, for the editor to open at.
  const docsRef = useRef<HTMLElement>(null);
  function readAnchor(): Anchor | null {
    const desk = [...(docsRef.current?.querySelectorAll<HTMLElement>('.doc-desk') ?? [])].at(-1);
    if (!desk) return null;
    const tops = blockTops(desk);
    const line = desk.scrollTop + desk.clientHeight * READING_LINE;
    let at: { p: (typeof paragraphs)[number]; top: number } | null = null;
    for (const p of paragraphs) {
      const top = tops.get(p.block);
      if (top === undefined) continue;
      if (!at || top <= line) at = { p, top };
      if (top > line) break;
    }
    return at && { index: at.p.index, text: at.p.text, offset: at.top - desk.scrollTop, top: atTop(desk) };
  }
  // To Edit: the panel's sections and the floating button leave first, then the editor comes in where the reader is.
  // The thumbnail goes under the page meanwhile, and is let get there.
  const [leaving, leave] = useLeave();
  const tucking = () => [...(docsRef.current?.querySelectorAll('.docs-against > *') ?? [])].flatMap((el) => el.getAnimations()).filter((a) => a instanceof CSSAnimation && a.animationName === 'against-in');
  const newDraft = () => {
    const at = readAnchor();
    leave(() => onNewDraft(at), tucking);
  };

  // The Desk's lens switch and `[` `]` keys, through the handle: where the reader is, and leaving for another lens.
  useEffect(() => {
    if (!lens) return;
    lens.current = { anchor: readAnchor, leave: (then) => { const at = readAnchor(); leave(() => then(at), tucking); }, fold: () => (shown === 'side' ? changeView('stack', true) : null) };
    return () => {
      lens.current = null;
    };
  });

  // Side by side isn't offered on a phone.
  const phone = usePhone();
  const shown: DocView = phone ? 'stack' : docView;
  // The other view opens where the reader is, so the page being read is the one that flies.
  function changeView(v: DocView, quick = false) {
    const at = readAnchor();
    const block = at && paragraphs.find((p) => p.index === at.index)?.block;
    if (at && block !== undefined && block !== null) setFocus((f) => ({ block, nonce: (f?.nonce ?? 0) + 1, instant: true, offset: at.offset, top: at.top }));
    refocus.current = document.activeElement?.matches('.against-thumb, .against-collapse') ?? false;
    setComes(null);
    return onDocView(v, quick);
  }
  // The button pressed goes with the view it was in: the one that undoes it takes the focus.
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    docsRef.current?.querySelector<HTMLElement>('.against-thumb, .against-collapse')?.focus({ preventScroll: true });
  }, [shown]);
  const esc = useRef<() => boolean>(() => false);
  esc.current = () => {
    if (shown !== 'side') return false;
    changeView('stack');
    return true;
  };

  // Opened from the panel or the keys: on a phone the page may be scrolled out of sight above or below the panel.
  function openHere(block: number) {
    showPageOnPhone(docsRef.current);
    open(block);
  }
  const go = useRef({ next: () => {}, prev: () => {} });
  go.current = {
    next: () => nextChange && openHere(nextChange.block),
    prev: () => prevChange && openHere(prevChange.block),
  };
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.closest('input, textarea, select') || t.isContentEditable)) return;
      if (e.key === 'j' || e.key === 'J') go.current.next();
      else if (e.key === 'k' || e.key === 'K') go.current.prev();
      else if (e.key !== 'Escape' || !esc.current()) return;
      e.preventDefault();
    }
    // On the document, not the window: it hears a key before App's Esc-is-Back (on the window) does, so Escape
    // makes the other draft small first and only then leaves.
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Keep the current change in sight in the list. Not on a phone: there the list doesn't scroll on its own, so this
  // would scroll the screen back up to it, away from the page the change was just opened on.
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (isPhone()) return;
    listRef.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [run.at]);

  // A glide waits until the pages have landed; a jump is made before they set off.
  const focusNow = arriving && !focus?.instant ? null : focus;
  const position = index >= 0 ? `${formatCount(index + 1)} of ${formatCount(summaries.length)}` : plural(summaries.length, 'change');
  // On a phone the changes are a menu from the bottom bar (BarMenu), with the ring and the place in them at its top,
  // rather than a list to scroll past above the page (owner, 2026-12-22).
  const where = (
    <>
      {summaries.length > 0 && index >= 0 && <ProgressRing value={(index + 1) / summaries.length} />}
      {summaries.length > 0 && <span aria-label={index >= 0 ? `Change ${position}` : undefined}>{position}</span>}
    </>
  );
  const list = (onOpen: (block: number) => void, ref?: typeof listRef) => (
    <ol className="changes-list side-list sec-list" ref={ref} aria-label="Changed sections">
      {sections.map((s) => {
        const first = s.changes[0]!.block;
        return (
          <RevealItem key={first} reveal={reveal} at={reveal.delays.get(redline.blocks[first]!) ?? 0}>
            <SectionRow section={s} blocks={redline.blocks} most={most} current={run.at} seen={seen} flags={flags} onOpen={onOpen} />
          </RevealItem>
        );
      })}
    </ol>
  );

  return (
    <div className={['review', flewIn && 'flown', quiet && 'quiet', leaving && 'leaving', 'with-against'].filter(Boolean).join(' ')}>
      <div className="review-body">
        <aside className="changes-panel side-panel" aria-label="Changes">
          <PanelHead
            back={back}
            title={<h1 className="side-title">{revised.name}</h1>}
            sub={
              <>
                {summaries.length > 0 && (
                  <span className="side-total">
                    <span className="added">+{formatCount(redline.stats.wordsInserted)}</span>
                    <span className="removed">−{formatCount(redline.stats.wordsDeleted)}</span> words
                  </span>
                )}
                <span>Compared with {numbers ? `Draft ${formatCount(numbers.original)}` : original.name}</span>
              </>
            }
            actions={<ExportMenu run={run} />}
            mode={leaving ? 'edit' : 'review'}
            onMode={lens ? undefined : (m) => m === 'edit' && newDraft()}
          />
          {summaries.length === 0 ? (
            <div className="changes-empty">
              <Notice kind="ok" lead="No differences.">
                The two drafts have the same text.
              </Notice>
            </div>
          ) : (
            !phone && list(openHere, listRef)
          )}

          <div className="changes-foot side-foot">
            <div className="changes-nav">
              {phone && summaries.length > 0 ? (
                <BarMenu
                  icon={<ListChecks size={16} strokeWidth={1.7} aria-hidden="true" />}
                  label="Changes"
                  count={summaries.length}
                  head={<span className="changes-pos">{where}</span>}
                  className="review-change-menu"
                >
                  {(close) =>
                    list((block) => {
                      openHere(block);
                      close();
                    })
                  }
                </BarMenu>
              ) : (
                <span className="changes-pos">{where}</span>
              )}
              {summaries.length > 0 && (
                <button
                  className="icon-btn"
                  onClick={go.current.prev}
                  disabled={!prevChange}
                  aria-label="Previous change"
                  title="Previous change (K)"
                >
                  <ChevronUp size={16} strokeWidth={1.7} aria-hidden="true" />
                </button>
              )}
              {summaries.length === 0 || (allReviewed && index === summaries.length - 1) ? (
                <button className="btn primary" onClick={onCompareNext}>
                  <FilePlus size={15} strokeWidth={1.7} aria-hidden="true" />
                  Add next draft
                </button>
              ) : (
                <button className="btn primary" onClick={go.current.next} disabled={!nextChange}>
                  {index === summaries.length - 1 ? 'Next unreviewed' : 'Next change'}
                  <kbd aria-hidden="true">J</kbd>
                </button>
              )}
            </div>
          </div>
        </aside>

        <RevealContext.Provider value={reveal}>
        <section className="review-docs" ref={docsRef} aria-label="Drafts">
          {shown === 'side' ? (
            <SideBySideView
              blocks={redline.blocks}
              original={original}
              revised={revised}
              focus={focusNow}
              current={run.at}
              onPick={(b) => open(b, false)}
              comments={comments}
              over={<AgainstOpen onCollapse={() => changeView('stack')}>{picker('name')}</AgainstOpen>}
            />
          ) : (
            <StackView
              blocks={redline.blocks}
              revised={revised}
              focus={focusNow}
              current={run.at}
              onPick={(b) => open(b, false)}
              comments={comments}
              // To the left of the page, staying there as it scrolls; on a phone, over its top.
              beside={(desk, paged) =>
                phone ? (
                  <div className="docs-against over">{picker('pill')}</div>
                ) : (
                  <div className={comes ? `docs-against ${comes}` : 'docs-against'}>
                    <AgainstThumb draft={original} blocks={redline.blocks} desk={desk} paged={paged} current={run.at} onOpen={() => changeView('side')}>
                      {picker('name')}
                    </AgainstThumb>
                  </div>
                )
              }
            />
          )}
          {/* The next draft, written here: the reviewed draft opens in the editor to be changed. */}
          {!lens && (
            <button className="btn primary new-draft-btn" onClick={newDraft}>
              <PenLine size={15} strokeWidth={1.7} aria-hidden="true" />
              {resuming ? 'Continue New Draft' : 'Edit Into New Draft'}
            </button>
          )}
        </section>
        </RevealContext.Provider>
      </div>
    </div>
  );
}

/** A row of the list, sliding 8px in from the left `at` ms after Review opened (app.css change-row-in). The delay is
 * set once, when the row appears: rewritten on a later render, it would count from the animation's start and bring
 * every row still waiting in at once. */
function RevealItem({ reveal, at, children }: { reveal: Reveal; at: number; children: ReactNode }) {
  const [delay] = useState(() => revealDelay(reveal, at));
  return <li style={{ animationDelay: delay }}>{children}</li>;
}

/** How far through the list: a small ring that fills clockwise from the top. */
function ProgressRing({ value }: { value: number }) {
  const r = 6.5;
  const c = 2 * Math.PI * r;
  return (
    <svg className="progress-ring" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <circle className="progress-ring-track" cx="8" cy="8" r={r} />
      <circle className="progress-ring-fill" cx="8" cy="8" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, value)))} />
    </svg>
  );
}
