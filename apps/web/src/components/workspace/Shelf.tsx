// The Shelf: every project, each as the pile of its drafts, the latest on top and the earlier ones' edges showing
// behind it (one per draft, at most four). A pile opens its project's Table, its top page growing into the Table's
// last page. A new project starts by dropping its drafts here, however many there are: they are put in date order,
// and each is compared with the one before it.
import { FlaskConical, PenLine, Upload } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { formatDay, projectUnreviewed, type Project, type Run } from '../../model.ts';
import { PageSheet } from '../DraftPage.tsx';
import { plural, titleCase } from '../ui.tsx';
import { useFlown } from './zoom.ts';

const DOCX = '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function Shelf({
  projects,
  runs,
  onOpen,
  onFiles,
  onSamples,
}: {
  projects: Project[];
  runs: Run[];
  onOpen: (id: number) => void;
  /** Drafts dropped in or chosen: a new project. */
  onFiles: (files: File[]) => void;
  /** The made-up equipment lease, two drafts of it. */
  onSamples: () => void;
}) {
  const [over, setOver] = useState(false);
  const flown = useFlown();
  // Most recently touched first: the project with the newest draft or draft in progress.
  const sorted = useMemo(() => [...projects].sort((a, b) => touched(b).localeCompare(touched(a))), [projects]);
  const empty = projects.length === 0;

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

      <div className={empty ? 'shelf-grid empty' : 'shelf-grid'}>
        <div className="shelf-new-cell">
          <label
            className={over ? 'shelf-new over' : 'shelf-new'}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOver(false);
              if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
            }}
          >
            <input
              type="file"
              className="sr-only"
              multiple
              accept={DOCX}
              aria-label="Start a project from Word files"
              onChange={(e) => {
                if (e.target.files?.length) onFiles([...e.target.files]);
                e.target.value = '';
              }}
            />
            <Upload size={26} strokeWidth={1.4} aria-hidden="true" />
            <b>New Project</b>
            <span>Drop its drafts here, or click to choose .docx files</span>
          </label>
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
          const behind = Math.min(4, p.drafts.length - 1);
          return (
            <button key={p.id} className="shelf-project" style={{ '--i': i } as CSSProperties} onClick={() => onOpen(p.id)}>
              <span className="shelf-pile" style={{ aspectRatio: String(latest.layout.page.widthPt / latest.layout.page.heightPt) }}>
                {Array.from({ length: behind }, (_, k) => (
                  <span key={k} className="shelf-sheet" style={{ '--n': behind - k } as CSSProperties} aria-hidden="true" />
                ))}
                <span className="shelf-top vt" style={{ '--vt': `d-${latest.id}` } as CSSProperties}>
                  <PageSheet draft={latest} />
                </span>
                {writing > 0 && (
                  <span className="shelf-writing">
                    <PenLine size={12} strokeWidth={1.8} aria-hidden="true" />
                    Being written
                  </span>
                )}
              </span>
              <span className="shelf-name">{titleCase(p.name) || 'New Project'}</span>
              <span className="shelf-meta">
                {plural(p.drafts.length, 'draft')} · {formatDay(latest.date.iso)}
                {due > 0 && <span className="shelf-due">{plural(due, 'change')} unread</span>}
              </span>
            </button>
          );
        })}
      </div>
    </main>
  );
}

/** When a project was last added to or written in. */
function touched(p: Project): string {
  return [...p.drafts.map((d) => d.addedAt), ...(p.inProgress ?? []).map((w) => w.savedAt)].sort().at(-1) ?? '';
}
