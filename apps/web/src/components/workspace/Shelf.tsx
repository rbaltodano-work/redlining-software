// Home (the Shelf): every project, each as the pile of its drafts, the latest on top and the earlier ones' edges showing
// behind it (two at most; the rest lie squarely under them). A pile opens its project's Table, its top page growing
// into the Table's last page and every sheet behind flying to its draft's page. A new project starts on its own page (NewProject.tsx),
// which also comes up to take files held over this one. The arrow keys step through the projects (← and → in order, ↑ and ↓ a
// row at a time) and Enter opens the one stepped to. A "…" on the pile's top page renames or deletes the project (owner,
// 2026-12-23): it comes up as a draft's does on the Table, and by touch, with no pointer to rest there, it is always there.
import { FlaskConical, PenLine, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { formatDay, projectUnreviewed, type Project, type Run } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import { EditableName, typeOver } from '../ProjectHeader.tsx';
import { plural, titleCase } from '../ui.tsx';
import { ProjectActions } from './DraftActions.tsx';
import { useFlown } from './zoom.ts';

export function Shelf({
  projects,
  runs,
  onOpen,
  onRename,
  onDelete,
  onNew,
  onSamples,
}: {
  projects: Project[];
  runs: Run[];
  onOpen: (id: number) => void;
  onRename: (p: Project, name: string) => void;
  onDelete: (p: Project) => void;
  /** To the New Project page. */
  onNew: () => void;
  /** The made-up equipment lease, two drafts of it. */
  onSamples: () => void;
}) {
  const flown = useFlown();
  /** The project whose name is being typed over. */
  const [renaming, setRenaming] = useState<number | null>(null);
  // Most recently touched first: the project with the newest draft or draft in progress.
  const sorted = useMemo(() => [...projects].sort((a, b) => touched(b).localeCompare(touched(a))), [projects]);
  const empty = projects.length === 0;

  // The keys. The first press lands on the first project (the one touched last); the one stepped to is focused, so
  // Enter opens it as a click would. It looks pointed at, not ringed, as on the Table (`data-keyed`, until the pointer
  // moves or Tab is pressed). ↑ and ↓ go to the row above or below, to the project nearest across.
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const unkey = () => grid.current?.removeAttribute('data-keyed');
    // By the input last used, as on the Table (`data-touch`).
    const touched = (e: PointerEvent) => grid.current?.toggleAttribute('data-touch', e.pointerType === 'touch');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') unkey();
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      const t = e.target;
      if (t instanceof HTMLElement && t.closest('input, textarea, select, [role="listbox"], [role="menu"], [contenteditable]:not([contenteditable="false"])')) return;
      const items = [...(grid.current?.querySelectorAll<HTMLButtonElement>('.shelf-open') ?? [])];
      if (!items.length) return;
      // From a project's "…" too.
      const at = items.findIndex((b) => b.parentElement!.contains(document.activeElement));
      let to = 0;
      if (at < 0 || e.key === 'Home') to = 0;
      else if (e.key === 'End') to = items.length - 1;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') to = Math.max(0, Math.min(items.length - 1, at + (e.key === 'ArrowLeft' ? -1 : 1)));
      else {
        // The nearest row above or below, and in it the project whose middle is nearest across.
        const box = items[at]!.getBoundingClientRect();
        const mid = box.left + box.width / 2;
        const down = e.key === 'ArrowDown';
        const rows = items.map((b) => b.getBoundingClientRect()).map((r, i) => ({ i, top: r.top, mid: r.left + r.width / 2 }));
        const beyond = rows.filter((r) => (down ? r.top > box.top + 1 : r.top < box.top - 1));
        if (!beyond.length) return e.preventDefault();
        const row = down ? Math.min(...beyond.map((r) => r.top)) : Math.max(...beyond.map((r) => r.top));
        to = beyond.filter((r) => Math.abs(r.top - row) < 1).sort((a, b) => Math.abs(a.mid - mid) - Math.abs(b.mid - mid))[0]!.i;
      }
      const item = items[to];
      if (!item) return;
      e.preventDefault();
      grid.current?.setAttribute('data-keyed', '');
      item.focus({ preventScroll: true });
      item.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointermove', unkey);
    window.addEventListener('pointerdown', touched);
    window.addEventListener('pointermove', touched);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', unkey);
      window.removeEventListener('pointerdown', touched);
      window.removeEventListener('pointermove', touched);
    };
  }, []);

  return (
    <main className={flown ? 'ws-shelf flown' : 'ws-shelf'}>
      <header className="shelf-head">
        <h1>{empty ? 'Start With a Draft' : 'Projects'}</h1>
        <p>
          {empty
            ? 'A project is one document over time. Drop its drafts here, one or many, and they are kept together, in order, each compared with the one before.'
            : `${plural(projects.length, 'project')}, kept in this browser. Nothing leaves this computer.`}
        </p>
      </header>

      <div className={empty ? 'shelf-grid empty' : 'shelf-grid'} ref={grid}>
        <div className="shelf-new-cell">
          <button type="button" className="shelf-new" onClick={onNew}>
            <Upload size={26} strokeWidth={1.4} aria-hidden="true" />
            <b>New Project</b>
            <span>Choose its drafts, or drop them anywhere on this page</span>
          </button>
          <button type="button" className="btn small ghost shelf-sample" onClick={onSamples}>
            <FlaskConical size={13} strokeWidth={1.7} aria-hidden="true" />
            Try the Sample Lease
          </button>
        </div>

        {sorted.map((p, i) => {
          const latest = p.drafts.at(-1);
          if (!latest) return null;
          const due = projectUnreviewed(p, runs);
          const writing = p.inProgress?.length ?? 0;
          const name = titleCase(p.name) || 'New Project';
          return (
            <article key={p.id} className="shelf-project" style={{ '--i': i } as CSSProperties}>
              {/* Under all of it, taking the clicks: a button can't hold the "…", or a name being typed over. */}
              <button type="button" className="shelf-open" aria-labelledby={`shelf-name-${p.id}`} aria-describedby={`shelf-meta-${p.id}`} onClick={() => onOpen(p.id)} />
              <span className="shelf-pile" style={{ aspectRatio: String(latest.layout.page.widthPt / latest.layout.page.heightPt) }}>
                {p.drafts.slice(0, -1).map((draft, k, earlier) => {
                  // Every draft before the latest is a sheet behind it, oldest at the bottom, and flies to its page on
                  // the Table and back. Two show their edges; the rest lie squarely under the second (`buried`).
                  const back = earlier.length - k;
                  const n = Math.min(2, back);
                  return (
                    <span
                      key={draft.id}
                      className={back > 2 ? 'shelf-sheet vt buried' : 'shelf-sheet vt'}
                      style={{ '--n': n, '--vt': `d-${draft.id}` } as CSSProperties}
                      aria-hidden="true"
                    />
                  );
                })}
                <span className="shelf-top vt" aria-hidden="true" style={{ '--vt': `d-${latest.id}` } as CSSProperties}>
                  <PageSheet draft={latest} />
                </span>
                {writing > 0 && (
                  <span className="shelf-writing">
                    <PenLine size={12} strokeWidth={1.8} aria-hidden="true" />
                    Being written
                  </span>
                )}
                <span className="shelf-over">
                  <ProjectActions project={p} name={name} onRename={() => setRenaming(p.id)} onDelete={() => onDelete(p)} />
                </span>
              </span>
              {renaming === p.id ? (
                <ProjectName
                  id={`shelf-name-${p.id}`}
                  name={p.name}
                  onRename={(v) => onRename(p, v)}
                  onDone={() => setRenaming(null)}
                  onKeyLeave={() => {
                    // Back on its project, as if stepped to.
                    grid.current?.setAttribute('data-keyed', '');
                    grid.current?.querySelector<HTMLElement>(`[aria-labelledby="shelf-name-${p.id}"]`)?.focus({ preventScroll: true });
                  }}
                />
              ) : (
                <span className="shelf-name" id={`shelf-name-${p.id}`}>
                  {name}
                </span>
              )}
              <span className="shelf-meta" id={`shelf-meta-${p.id}`}>
                {plural(p.drafts.length, 'draft')} · {formatDay(latest.date.iso)}
                {due > 0 && <span className="shelf-due">{plural(due, 'change')} unread</span>}
              </span>
            </article>
          );
        })}
      </div>
    </main>
  );
}

/** A project's name under its pile while it is typed over: all of it selected to start with. Enter or leaving it saves,
 *  Escape doesn't. */
function ProjectName({ id, name, onRename, onDone, onKeyLeave }: { id: string; name: string; onRename: (name: string) => void; onDone: () => void; onKeyLeave: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const field = ref.current?.querySelector<HTMLElement>('.project-name');
    if (field) typeOver(field);
  }, []);
  return (
    // Its keys are its own, not App's way back or the steps between projects.
    <span className="shelf-name renaming" id={id} ref={ref} onBlur={onDone} onKeyDown={(e) => e.stopPropagation()}>
      <EditableName name={name} onRename={onRename} onKeyLeave={onKeyLeave} />
    </span>
  );
}

/** When a project was last added to or written in. */
function touched(p: Project): string {
  return [...p.drafts.map((d) => d.addedAt), ...(p.inProgress ?? []).map((w) => w.savedAt)].sort().at(-1) ?? '';
}
