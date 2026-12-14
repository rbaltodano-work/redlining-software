// Compare Drafts: a stage, not a form. Two pages side by side, centred in the space right of the sidebar, each blank
// ("Click to Upload Document") until its draft is chosen, then showing that draft's first page. Under them, one
// button and one line saying the one thing left to do; the button takes focus the moment both drafts are in. On
// Compare the pages fly into the review, where they land as a stack (pageFlight.ts). Past comparisons live in the
// sidebar, so nothing else competes here.
import { ArrowLeft, ArrowLeftRight, CircleCheck } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { Draft, Run, Slot } from '../model.ts';
import { DraftPage } from './DraftPage.tsx';
import { Notice, titleCase } from './ui.tsx';

const isDocx = (f: File) => /\.docx$/i.test(f.name);

export function ComparePage({
  drafts,
  loadError,
  runs,
  addingTo,
  onFiles,
  onClear,
  onSwap,
  onSamples,
  onCompare,
  onBack,
  onSampleRevision,
}: {
  drafts: Record<Slot, Draft | null>;
  loadError: { slot: Slot; message: string } | null;
  runs: Run[];
  /** The project the revised draft is going into, or null for a new project. */
  addingTo: string | null;
  /** Files for slots; the app reads them. */
  onFiles: (files: Partial<Record<Slot, File>>) => void;
  onClear: (slot: Slot) => void;
  onSwap: () => void;
  onSamples: () => void;
  onCompare: () => void;
  /** Adding to a project: leaves without adding, back to the project's Home. */
  onBack: () => void;
  /** Adding to a project: fills the revised page with a made-up next draft, for testing. */
  onSampleRevision: () => void;
}) {
  const { original, revised } = drafts;
  const ready = original !== null && revised !== null;
  const [over, setOver] = useState(false);
  const compareRef = useRef<HTMLButtonElement>(null);
  // The pages' entrance plays once, when the page opens.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setIntro(false), 900);
    return () => clearTimeout(t);
  }, []);

  // Adding to a project, Escape leaves too (unless a field or a pop-up has it).
  useEffect(() => {
    if (!addingTo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable], [role="dialog"], [role="listbox"]')) return;
      onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [addingTo, onBack]);

  // The next step is the primary button: give it focus as soon as it can be pressed.
  useEffect(() => {
    if (ready) compareRef.current?.focus({ preventScroll: true });
  }, [ready]);

  // Dropping two files fills both slots, older first. One file fills the first empty slot.
  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    const docx = files.filter(isDocx);
    const list = docx.length > 0 ? docx : files;
    if (list.length >= 2) {
      const [a, b] = [...list].sort((x, y) => x.lastModified - y.lastModified);
      onFiles({ original: a, revised: b });
    } else if (list[0]) {
      onFiles({ [!original ? 'original' : 'revised']: list[0] });
    }
  }

  const next =
    !original && !revised
      ? 'Start with the original draft, or drop both files at once.'
      : !revised
        ? 'Now choose the revised draft.'
        : 'Now choose the original draft.';

  return (
    <main
      className={over ? 'page compare-stage over' : 'page compare-stage'}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={drop}
    >
      {addingTo && (
        <button className="btn ghost page-back compare-back" onClick={onBack} title="Back without adding a draft (Esc)">
          <ArrowLeft size={15} strokeWidth={1.7} aria-hidden="true" />
          {titleCase(addingTo)}
        </button>
      )}
      <div className="stage">
        <header className="stage-head">
          <h1 className="page-title">{addingTo ? 'Add a Draft' : 'Compare Drafts'}</h1>
          <p className="page-sub">
            {addingTo
              ? `The new draft goes into ${addingTo}, compared with its latest. The files stay on this computer.`
              : 'Every change between two drafts of a Word document. The files stay on this computer.'}
          </p>
        </header>

        <div className={intro ? 'drafts-pages intro' : 'drafts-pages'}>
          {(['original', 'revised'] as const).map((slot) => (
            <div key={slot} className="draft-card" data-slot={slot}>
              <DraftPage
                slot={slot}
                draft={drafts[slot]}
                next={!drafts[slot] && (slot === 'original' || !!original)}
                onFile={(f) => onFiles({ [slot]: f })}
                onClear={() => onClear(slot)}
              />
            </div>
          ))}
          <button className="icon-btn swap-btn" onClick={onSwap} disabled={!original && !revised} aria-label="Swap drafts" title="Swap drafts">
            <ArrowLeftRight size={16} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>

        <div className="stage-foot">
          <button ref={compareRef} className="btn primary lg" disabled={!ready} onClick={onCompare}>
            Compare drafts
          </button>
          <p className={ready ? 'next-step ready' : 'next-step'} aria-live="polite">
            {ready ? (
              <>
                <CircleCheck size={16} strokeWidth={1.7} aria-hidden="true" />
                Ready. The revised draft will be marked against the original.
              </>
            ) : (
              next
            )}
          </p>
          {loadError && (
            <Notice kind="err" lead={`Couldn’t read the ${loadError.slot} draft.`}>
              {loadError.message}
            </Notice>
          )}
          {addingTo && original && !revised && (
            <p className="samples-line">
              No file handy?{' '}
              <button className="text-btn" onClick={onSampleRevision}>
                Generate a sample draft
              </button>
            </p>
          )}
          {runs.length === 0 && !original && !revised && (
            <p className="samples-line">
              No files handy?{' '}
              <button className="text-btn" onClick={onSamples}>
                Try it with sample drafts
              </button>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
