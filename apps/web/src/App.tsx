// Layout follows the company design system (DESIGN.md §3): the sidebar navigates (Sidebar.tsx); each place is a page
// (Compare) or a full-window screen (a project, Activity). The flow: choose two drafts → compare → step through the
// changes → add the next draft. Each comparison belongs to a project: one deal's drafts over time. A project has
// two views, with no tab bar: Home, where it stands (its drafts on a timeline among it), and Review, the comparison open. Projects are kept in
// this browser (store.ts). Every screen's primary button is the next step.
import { compareDocuments } from '@redline/diff-core';
import { A4, DocxReadError, findDocumentDate, readDocx } from '@redline/docx';
import { FilePlus } from 'lucide-react';
import { flushSync } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Activity } from './components/Activity.tsx';
import { ComparePage } from './components/ComparePage.tsx';
import type { DocLayout } from './components/Pages.tsx';
import type { ProjectTab } from './components/ProjectHeader.tsx';
import { ProjectHome } from './components/ProjectHome.tsx';
import { ReviewPage } from './components/ReviewPage.tsx';
import { beginFlight, captureDraftPages, captureStack, flyToReview } from './components/pageFlight.ts';
import { SettingsPage } from './components/SettingsPage.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import {
  isProjectDraft,
  projectName,
  sortDrafts,
  type DocView,
  type Draft,
  type DraftDate,
  type Project,
  type ProjectDraft,
  type Run,
  type Slot,
} from './model.ts';
import { sampleLayout, sampleOriginal, sampleRevised } from './samples.ts';
import { sampleRevision } from './sampleRevision.ts';
import { load, save } from './store.ts';

/** The reviewer's name in History until there are accounts. */
const CURRENT_USER = 'You';

type Screen = 'compare' | 'project' | 'activity' | 'settings';

const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** A draft's date: the one its text gives, else when Word last saved it, else the file's own date. */
function dateOf(doc: Parameters<typeof findDocumentDate>[0], saved: { modified?: string } | undefined, fileMs?: number): DraftDate {
  const found = findDocumentDate(doc);
  if (found) return { iso: found.date, source: 'document', text: found.text };
  if (saved?.modified) return { iso: saved.modified, source: 'saved' };
  return { iso: toIso(fileMs ?? Date.now()), source: 'file' };
}

export function App() {
  const [drafts, setDrafts] = useState<Record<Slot, Draft | null>>({ original: null, revised: null });
  const [loadError, setLoadError] = useState<{ slot: Slot; message: string } | null>(null);
  // Projects, and every comparison of two of their drafts, oldest first.
  const [projects, setProjects] = useState<Project[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [currentId, setCurrentId] = useState<number | null>(null);
  const current = runs.find((r) => r.id === currentId) ?? null;
  const [projectId, setProjectId] = useState<number | null>(null);
  const project = projects.find((p) => p.id === projectId) ?? null;
  // The project the Compare page adds its revised draft to; null starts a new project.
  const [addTo, setAddTo] = useState<number | null>(null);
  const [screen, setScreen] = useState<Screen>('compare');
  const [tab, setTab] = useState<ProjectTab>('review');
  // The document view last used, so the next comparison opens in it.
  const [docView, setDocView] = useState<DocView>('stack');
  // While the draft pages fly from the Compare page into the review (pageFlight.ts).
  const [arriving, setArriving] = useState(false);

  // Kept in this browser: read once, then written a moment after each change.
  useEffect(() => {
    void load().then((s) => {
      setProjects(s.projects);
      setRuns(s.runs);
      setLoaded(true);
    });
  }, []);
  const saveTimer = useRef(0);
  useEffect(() => {
    if (!loaded) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => void save({ projects, runs }), 300);
  }, [projects, runs, loaded]);

  const nextId = (items: { id: number }[]) => items.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  const allDrafts = () => projects.flatMap((p) => p.drafts);

  async function readDraft(file: File): Promise<Draft> {
    const doc = readDocx(new Uint8Array(await file.arrayBuffer()));
    const layout: DocLayout = { font: doc.font, page: doc.page ?? A4, spacing: doc.spacing };
    return { name: file.name.replace(/\.docx$/i, ''), doc, layout, date: dateOf(doc.paragraphs, doc.saved, file.lastModified) };
  }

  async function loadFiles(files: Partial<Record<Slot, File>>) {
    setLoadError(null);
    for (const slot of ['original', 'revised'] as const) {
      const file = files[slot];
      if (!file) continue;
      try {
        const draft = await readDraft(file);
        setDrafts((d) => ({ ...d, [slot]: draft }));
      } catch (err) {
        const message = err instanceof DocxReadError ? err.message : 'The file couldn’t be opened. Try saving it again in Word as a .docx.';
        setDrafts((d) => ({ ...d, [slot]: null }));
        setLoadError({ slot, message });
        return;
      }
    }
  }

  function loadSamples() {
    setLoadError(null);
    setAddTo(null);
    setDrafts({
      original: { name: 'Equipment lease – draft 1', doc: sampleOriginal, layout: sampleLayout, sample: true, date: dateOf(sampleOriginal.paragraphs, undefined) },
      revised: { name: 'Equipment lease – draft 2', doc: sampleRevised, layout: sampleLayout, sample: true, date: dateOf(sampleRevised.paragraphs, undefined) },
    });
  }

  /** The comparison of two drafts of a project: the one already made, or a new one. */
  function runFor(projectId: number, original: ProjectDraft, revised: ProjectDraft, list = runs): { run: Run; isNew: boolean } {
    const found = list.find((r) => r.originalId === original.id && r.revisedId === revised.id);
    if (found) return { run: found, isNew: false };
    return {
      isNew: true,
      run: {
        id: nextId(list),
        projectId,
        originalId: original.id,
        revisedId: revised.id,
        author: CURRENT_USER,
        notes: [],
        seen: [],
        at: null,
        redline: compareDocuments(original.doc, revised.doc),
        original,
        revised,
        comparedAt: new Date(),
      },
    };
  }

  function compare() {
    const { original, revised } = drafts;
    if (!original || !revised) return;
    // Into the project being added to, or a new project named after the drafts.
    let ids = nextId(allDrafts());
    const now = new Date().toISOString();
    const asProjectDraft = (d: Draft): ProjectDraft => (isProjectDraft(d) ? d : { ...d, id: ids++, addedAt: now });
    const a = asProjectDraft(original);
    const b = asProjectDraft(revised);
    const target = addTo !== null ? projects.find((p) => p.id === addTo) : undefined;
    const proj: Project = target
      ? { ...target, drafts: sortDrafts([...target.drafts.filter((d) => d.id !== a.id && d.id !== b.id), a, b]) }
      : { id: nextId(projects), name: projectName(revised.name), drafts: sortDrafts([a, b]) };
    const { run, isNew } = runFor(proj.id, a, b);

    // Copies of the two pages, taken before the Compare page goes, to fly into the review.
    const carried = captureDraftPages();
    if (carried) beginFlight();
    // Rendered at once, so the flight can find the review's pages.
    flushSync(() => {
      setProjects((ps) => (target ? ps.map((p) => (p.id === proj.id ? proj : p)) : [...ps, proj]));
      if (isNew) setRuns((rs) => [...rs, run]);
      setCurrentId(run.id);
      setProjectId(proj.id);
      setAddTo(null);
      setDrafts({ original: null, revised: null });
      setArriving(carried !== null);
      setDocView('stack'); // a new comparison opens on its list of changes
      setTab('review');
      setScreen('project');
    });
    if (carried) void flyToReview(carried, 'stack').finally(() => setArriving(false));
  }

  function select(runId: number, block: number) {
    setRuns((rs) =>
      rs.map((r) => (r.id === runId ? { ...r, at: block, seen: r.seen.includes(block) ? r.seen : [...r.seen, block] } : r)),
    );
  }

  /** The usual next round: a new draft for this project, compared with its latest. */
  function addDraft(p: Project) {
    setDrafts({ original: p.drafts.at(-1) ?? null, revised: null });
    setAddTo(p.id);
    setLoadError(null);
    setScreen('compare');
  }

  /**
   * Between a project's Home and the Compare page, the latest draft's page moves: adding a draft, the Home preview grows
   * into the Compare page's first page (the empty page for the new one appears beside it); going back, it shrinks back
   * into the preview. A view transition (app.css "New draft"). The class stays while either screen is up, so neither
   * page replays its own entrance once the transition ends. Straight there without the API or motion.
   */
  const morphing = useRef(false);
  function morph(update: () => void) {
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update();
    morphing.current = true;
    document.documentElement.classList.add('morph-new-draft');
    const t = document.startViewTransition(() => flushSync(update));
    void t.finished.finally(() => (morphing.current = false));
  }
  useEffect(() => {
    if (!morphing.current && screen !== 'compare' && !(screen === 'project' && tab === 'home')) {
      document.documentElement.classList.remove('morph-new-draft');
    }
  }, [screen, tab]);
  const growToCompare = (p: Project) => morph(() => addDraft(p));

  /** Leaves the Compare page without adding a draft: back to the project's Home. */
  function backFromAdding() {
    const id = addTo;
    if (id === null) return;
    morph(() => {
      setDrafts({ original: null, revised: null });
      setAddTo(null);
      setLoadError(null);
      setProjectId(id);
      setTab('home');
      setScreen('project');
    });
  }

  function openRun(id: number, block?: number) {
    const run = runs.find((r) => r.id === id);
    setCurrentId(id);
    if (run) setProjectId(run.projectId);
    if (block !== undefined) select(id, block);
    setTab('review');
    setScreen('project');
  }

  /** From the timeline: the comparison of two drafts, made now if it hasn't been. */
  function openPair(p: Project, original: ProjectDraft, revised: ProjectDraft) {
    const { run, isNew } = runFor(p.id, original, revised);
    if (isNew) setRuns((rs) => [...rs, run]);
    setCurrentId(run.id);
    setProjectId(p.id);
    setDocView('stack');
    setTab('review');
    setScreen('project');
  }

  /**
   * Settings' Start Over: every project and comparison gone, and one new project holding only the first sample draft,
   * so a project can be seen at its start.
   */
  function startOver() {
    const first: ProjectDraft = {
      name: 'Equipment lease – draft 1',
      doc: sampleOriginal,
      layout: sampleLayout,
      sample: true,
      date: dateOf(sampleOriginal.paragraphs, undefined),
      id: 1,
      addedAt: new Date().toISOString(),
    };
    setProjects([{ id: 1, name: projectName(first.name), drafts: [first] }]);
    setRuns([]);
    setCurrentId(null);
    setDrafts({ original: null, revised: null });
    setAddTo(null);
    openProject(1);
  }

  function openProject(id: number) {
    setProjectId(id);
    setTab('home');
    setScreen('project');
  }

  /** The Review tab shows the project's comparison last open, or else its two latest drafts. */
  function showTab(next: ProjectTab) {
    if (next === 'review' && project && current?.projectId !== project.id) {
      const [a, b] = project.drafts.slice(-2);
      if (a && b) return openPair(project, a, b);
    }
    setTab(next);
  }

  /** Changes the review's view. Going side by side, the stack's two top pages fly apart into place. */
  function setView(v: DocView) {
    if (v === 'side' && docView === 'stack') {
      const carried = captureStack();
      if (carried) document.documentElement.classList.add('page-flight');
      setDocView('side');
      if (carried) void flyToReview(carried, 'side');
    } else {
      setDocView(v);
    }
  }

  function setDraftDate(p: Project, draftId: number, iso: string) {
    setProjects((ps) =>
      ps.map((x) =>
        x.id === p.id
          ? { ...x, drafts: sortDrafts(x.drafts.map((d) => (d.id === draftId ? { ...d, date: { iso, source: 'edited' } } : d))) }
          : x,
      ),
    );
  }

  function renameProject(p: Project, name: string) {
    setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, name } : x)));
  }

  function describeProject(p: Project, description: string) {
    setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, description } : x)));
  }

  function addNote(runId: number, text: string) {
    setRuns((rs) => rs.map((r) => (r.id === runId ? { ...r, notes: [...r.notes, { text, at: new Date() }] } : r)));
  }

  const place = screen === 'project' && !project ? 'compare' : screen;
  const reviewing = screen === 'project' && tab === 'review' && current && project && current.projectId === project.id ? current : null;
  // Home, unless a comparison of this project is open in Review.
  const home = screen === 'project' && !reviewing;

  return (
    <>
      <Sidebar
        place={place}
        projects={projects}
        runs={runs}
        currentProjectId={projectId}
        onNewProject={() => {
          setDrafts({ original: null, revised: null });
          setAddTo(null);
          setLoadError(null);
          setScreen('compare');
        }}
        onOpenProject={openProject}
        onSettings={() => setScreen('settings')}
      />

      {screen === 'project' && project ? (
        <main className="screen project-screen">
          {home ? (
            <ProjectHome
              key={project.id}
              project={project}
              runs={runs}
              onOpenPair={(a, b) => openPair(project, a, b)}
              onSetDate={(draftId, iso) => setDraftDate(project, draftId, iso)}
              onReview={() => showTab('review')}
              onAddDraft={() => growToCompare(project)}
              onRename={(name) => renameProject(project, name)}
              onDescribe={(d) => describeProject(project, d)}
            />
          ) : reviewing ? (
            // Keyed by the run, so every comparison plays its entrance again.
            <ReviewPage
              key={reviewing.id}
              run={reviewing}
              docView={docView}
              onDocView={setView}
              onSelect={(block) => select(reviewing.id, block)}
              onCompareNext={() => addDraft(project)}
              arriving={arriving}
            />
          ) : null}
        </main>
      ) : screen === 'settings' ? (
        <SettingsPage onStartOver={startOver} />
      ) : screen === 'activity' ? (
        <main className="screen history">
          <header className="page-head screen-head">
            <div className="page-head-text">
              <h1 className="page-title">Activity</h1>
              <p className="page-sub">Comparisons and the notes written about them. Kept in this browser.</p>
            </div>
          </header>
          {current ? (
            <Activity
              runs={runs}
              currentId={current.id}
              onAddNote={addNote}
              onOpen={(id) => openRun(id)}
              onJump={(block) => openRun(current.id, block)}
            />
          ) : (
            <div className="card empty-state">
              <p className="page-empty">Nothing compared yet. Comparisons and the notes you write about them show here.</p>
              <button className="btn primary" onClick={() => setScreen('compare')}>
                <FilePlus size={15} strokeWidth={1.7} aria-hidden="true" />
                Compare drafts
              </button>
            </div>
          )}
        </main>
      ) : (
        <ComparePage
          drafts={drafts}
          loadError={loadError}
          runs={runs}
          addingTo={addTo !== null ? (projects.find((p) => p.id === addTo)?.name ?? null) : null}
          onFiles={(files) => void loadFiles(files)}
          onClear={(slot) => setDrafts((d) => ({ ...d, [slot]: null }))}
          onSwap={() => setDrafts((d) => ({ original: d.revised, revised: d.original }))}
          onSamples={loadSamples}
          onCompare={compare}
          onBack={backFromAdding}
          onSampleRevision={() => {
            const name = projects.find((p) => p.id === addTo)?.name || 'Sample';
            setLoadError(null);
            setDrafts((d) => (d.original ? { ...d, revised: sampleRevision(d.original, `${name} – sample draft`) } : d));
          }}
        />
      )}
    </>
  );
}
