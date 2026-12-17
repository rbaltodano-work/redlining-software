// Layout follows the company design system (DESIGN.md §3): the sidebar navigates (Sidebar.tsx); each place is a page
// (Compare) or a full-window screen (a project, Activity). The flow: choose two drafts → compare → step through the
// changes → add the next draft. Each comparison belongs to a project: one deal's drafts over time. A project has
// two views, with no tab bar: Home, where it stands (its drafts on a timeline among it), and Review, the comparison open. Projects are kept in
// this browser (store.ts). Every screen's primary button is the next step.
import { compareDocuments, type Paragraph } from '@redline/diff-core';
import { A4, DocxReadError, findDocumentDate, readDocx } from '@redline/docx';
import { FilePlus } from 'lucide-react';
import { flushSync } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Activity } from './components/Activity.tsx';
import { ComparePage } from './components/ComparePage.tsx';
import { DraftEditor } from './components/DraftEditor.tsx';
import { MergePage } from './components/MergePage.tsx';
import type { DocLayout } from './components/Pages.tsx';
import type { ProjectTab } from './components/ProjectHeader.tsx';
import { ProjectHome } from './components/ProjectHome.tsx';
import { ReviewPage } from './components/ReviewPage.tsx';
import type { Anchor } from './components/SidePanel.tsx';
import { flyPages } from './components/pageFlight.ts';
import { SettingsPage } from './components/SettingsPage.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import {
  isProjectDraft,
  projectName,
  sortDrafts,
  type DocView,
  type Draft,
  type DraftDate,
  type DraftInProgress,
  type DraftSide,
  type Project,
  type ProjectDraft,
  type Run,
  type Slot,
} from './model.ts';
import { sampleLayout, sampleOriginal, sampleRevised } from './samples.ts';
import { sampleRevision } from './sampleRevision.ts';
import { load, save } from './store.ts';
import { titleCase } from './components/ui.tsx';

/** Wider than this, there's room for both drafts beside the list of changes, so a comparison opens side by side. */
const WIDE = 1920;
const openingView = (): DocView => (window.innerWidth > WIDE ? 'side' : 'stack');

/** The reviewer's name in History until there are accounts. */
const CURRENT_USER = 'You';

type Screen = 'compare' | 'project' | 'edit' | 'merge' | 'activity' | 'settings';

/** The next draft being written in the editor: changes to one of a project's drafts, kept until saved or discarded. */
interface WorkingDraft {
  projectId: number;
  /** The draft it was started from. */
  baseId: number;
  name: string;
  paragraphs: Paragraph[];
}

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
  // Compare Existing: the Compare page holds two of addTo's own drafts, the other one picked on its timeline.
  const [existing, setExisting] = useState(false);
  const [screen, setScreen] = useState<Screen>('compare');
  const [tab, setTab] = useState<ProjectTab>('review');
  // The document view last used, so the next comparison opens in it.
  const [docView, setDocView] = useState<DocView>(openingView);
  // While the draft pages fly into the review, or between its views (pageFlight.ts).
  const [arriving, setArriving] = useState(false);
  // The next draft being written in the editor, as typed: kept in the browser only when saved (the project's
  // inProgress); between saves it lasts while the tab is open.
  const [working, setWorking] = useState<WorkingDraft | null>(null);
  // Switching between Review and Edit (one screen, two modes): where the reader was, for the other mode to open at,
  // quietly. Read by the mode as it mounts, and cleared once it has, so any other way in plays the full entrance.
  const [handoff, setHandoff] = useState<Anchor | null>(null);
  useEffect(() => {
    if (handoff) setHandoff(null);
  }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps
  // Where Review's back button goes: the project's Home, or Activity when the comparison was opened from there.
  const [reviewFrom, setReviewFrom] = useState<'home' | 'activity'>('home');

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
    // With the tab hidden (perhaps closing), at once: the editor saves its draft then.
    if (document.visibilityState === 'hidden') void save({ projects, runs });
    else saveTimer.current = window.setTimeout(() => void save({ projects, runs }), 300);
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

    // The two pages fly from the Compare page into the review.
    const view = openingView();
    const flight = flyPages((flying) => {
      setProjects((ps) => (target ? ps.map((p) => (p.id === proj.id ? proj : p)) : [...ps, proj]));
      if (isNew) setRuns((rs) => [...rs, run]);
      setCurrentId(run.id);
      setProjectId(proj.id);
      setAddTo(null);
      setExisting(false);
      setDrafts({ original: null, revised: null });
      setArriving(flying);
      setDocView(view); // a new comparison opens stacked, or side by side on a wide screen
      setReviewFrom('home');
      setTab('review');
      setScreen('project');
    });
    void flight?.then(() => setArriving(false));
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
    setExisting(false);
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

  /** Compare Existing: the Compare page with the latest draft on the right and the left empty, to pick on the timeline. */
  const compareExisting = (p: Project) =>
    morph(() => {
      setDrafts({ original: null, revised: p.drafts.at(-1) ?? null });
      setAddTo(p.id);
      setExisting(true);
      setLoadError(null);
      setScreen('compare');
    });

  /** Leaves the Compare page without adding a draft: back to the project's Home. */
  function backFromAdding() {
    const id = addTo;
    if (id === null) return;
    morph(() => {
      setDrafts({ original: null, revised: null });
      setAddTo(null);
      setExisting(false);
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
    setReviewFrom('activity');
    setTab('review');
    setScreen('project');
  }

  /** From the timeline: the comparison of two drafts, made now if it hasn't been; at one of its changes if `block` is given. */
  function openPair(p: Project, original: ProjectDraft, revised: ProjectDraft, block?: number) {
    const { run, isNew } = runFor(p.id, original, revised);
    if (isNew) setRuns((rs) => [...rs, run]);
    if (block !== undefined) select(run.id, block);
    setCurrentId(run.id);
    setProjectId(p.id);
    setDocView(openingView());
    setReviewFrom('home');
    setTab('review');
    setScreen('project');
  }

  /**
   * The editor on a draft of the project, to write the next draft by changing it: the working copy if there is one,
   * else the draft in progress saved from it, else its text.
   */
  function editDraft(p: Project, baseId: number, at: Anchor | null = null) {
    const base = p.drafts.find((d) => d.id === baseId);
    if (!base) return;
    if (!(working?.projectId === p.id && working.baseId === baseId)) {
      const saved = p.inProgress?.find((w) => w.baseId === baseId);
      setWorking({
        projectId: p.id,
        baseId,
        name: saved?.name ?? `${titleCase(p.name)} – Draft ${p.drafts.length + 1}`,
        paragraphs: saved?.paragraphs ?? base.doc.paragraphs,
      });
    }
    setHandoff(at);
    setScreen('edit');
  }

  /**
   * From Home (the timeline or Drafts in Progress): back into a draft in progress. The editor's Review mode is then
   * the comparison that ends at the draft it was started from, as when it was started from Review.
   */
  function continueDraft(p: Project, baseId: number) {
    const i = p.drafts.findIndex((d) => d.id === baseId);
    const before = p.drafts[i - 1];
    if (i > 0 && before) {
      const { run, isNew } = runFor(p.id, before, p.drafts[i]!);
      if (isNew) setRuns((rs) => [...rs, run]);
      setCurrentId(run.id);
      setTab('review');
    } else {
      setTab('home');
    }
    setReviewFrom('home');
    editDraft(p, baseId);
  }

  /**
   * The editor on a draft of the project with text already changed from it (put back from an earlier draft, or two
   * markups combined): the working copy, opened at `at`. Its Review mode is the comparison ending at that draft.
   */
  function editWith(p: Project, baseId: number, paragraphs: Paragraph[], at: Anchor | null) {
    const i = p.drafts.findIndex((d) => d.id === baseId);
    const before = p.drafts[i - 1];
    if (i > 0 && before) {
      const { run, isNew } = runFor(p.id, before, p.drafts[i]!);
      if (isNew) setRuns((rs) => [...rs, run]);
      setCurrentId(run.id);
      setTab('review');
    } else setTab('home');
    setReviewFrom('home');
    const saved = p.inProgress?.find((w) => w.baseId === baseId);
    setWorking({
      projectId: p.id,
      baseId,
      name: (working?.projectId === p.id && working.baseId === baseId ? working.name : saved?.name) ?? `${titleCase(p.name)} – Draft ${p.drafts.length + 1}`,
      paragraphs,
    });
    setHandoff(at);
    setScreen('edit');
  }

  /**
   * Puts back one paragraph's wording as an earlier draft had it (Home's Who Wrote What): the editor on the latest
   * draft (or the next draft already being written from it), with that paragraph changed, open at it.
   */
  function restoreWording(p: Project, paragraph: number, text: string) {
    const latest = p.drafts.at(-1);
    if (!latest) return;
    const current =
      (working?.projectId === p.id && working.baseId === latest.id ? working.paragraphs : null) ??
      p.inProgress?.find((w) => w.baseId === latest.id)?.paragraphs ??
      latest.doc.paragraphs;
    // The paragraph as the latest draft has it, found again in a draft already being changed.
    const was = latest.doc.paragraphs[paragraph]?.text;
    let at = current.findIndex((q) => q.text === was);
    if (at === -1) at = Math.min(paragraph, current.length - 1);
    const old = current[at];
    // The clause keeps the number it has now: the wording comes back, not an old place in the draft.
    const NUMBER = /^\s*\d+[A-Za-z]?(?:\.\d+)*\.?(?=\s)/;
    const number = old?.text.match(NUMBER)?.[0];
    const put = number && NUMBER.test(text) ? text.replace(NUMBER, number) : text;
    const paragraphs = current.map((q, k) => (k === at ? { text: put, ...(old?.align && { align: old.align }) } : q));
    editWith(p, latest.id, paragraphs, { index: at, text: put, offset: 160 });
  }

  /** Who sent a draft (null: not said), or its milestone (empty: none). */
  function setDraftInfo(p: Project, draftId: number, info: { side?: DraftSide | null; milestone?: string }) {
    setProjects((ps) =>
      ps.map((x) =>
        x.id === p.id
          ? {
              ...x,
              drafts: x.drafts.map((d) => {
                if (d.id !== draftId) return d;
                const next = { ...d };
                if (info.side !== undefined) {
                  if (info.side) next.side = info.side;
                  else delete next.side;
                }
                if (info.milestone !== undefined) {
                  if (info.milestone) next.milestone = info.milestone;
                  else delete next.milestone;
                }
                return next;
              }),
            }
          : x,
      ),
    );
  }

  /** Keeps the editor's text as the project's draft in progress (replacing the one saved before); the editor stays open. */
  function saveProgress(p: Project, w: WorkingDraft, paragraphs: Paragraph[]) {
    const kept: DraftInProgress = { baseId: w.baseId, name: w.name.trim() || `Draft ${p.drafts.length + 1}`, paragraphs, savedAt: new Date().toISOString() };
    setProjects((ps) =>
      ps.map((x) => (x.id === p.id ? { ...x, inProgress: [...(x.inProgress ?? []).filter((d) => d.baseId !== w.baseId), kept] } : x)),
    );
    setWorking((cur) => (cur?.projectId === p.id && cur.baseId === w.baseId ? { ...cur, name: kept.name, paragraphs } : cur));
  }

  /** Drops the draft in progress started from a draft, if one was saved. */
  const dropProgress = (projects: Project[], projectId: number, baseId: number) =>
    projects.map((x) => (x.id === projectId && x.inProgress ? { ...x, inProgress: x.inProgress.filter((d) => d.baseId !== baseId) } : x));

  /**
   * Finishes the draft: the editor's text becomes the project's newest draft, dated today, and its comparison with the
   * one it changed opens.
   */
  function finishWorking(p: Project, w: WorkingDraft, paragraphs: Paragraph[]) {
    const base = p.drafts.find((d) => d.id === w.baseId);
    if (!base) return;
    const draft: ProjectDraft = {
      name: w.name.trim() || `Draft ${p.drafts.length + 1}`,
      doc: { paragraphs },
      layout: base.layout,
      date: { iso: toIso(Date.now()), source: 'written' },
      id: nextId(allDrafts()),
      addedAt: new Date().toISOString(),
    };
    const { run } = runFor(p.id, base, draft);
    setProjects((ps) => dropProgress(ps, p.id, w.baseId).map((x) => (x.id === p.id ? { ...x, drafts: sortDrafts([...x.drafts, draft]) } : x)));
    setRuns((rs) => [...rs, run]);
    setCurrentId(run.id);
    setWorking(null);
    setDocView(openingView());
    setReviewFrom('home');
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
    setWorking(null);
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
    if (next === 'review') setReviewFrom('home');
    setTab(next);
  }

  /** Changes the review's view: the stack's two top pages move apart into place side by side, and back. */
  function setView(v: DocView) {
    if (v === docView) return;
    // Held while they fly, like a review opened from Compare, so the drafts don't scroll under the moving pages.
    const flight = flyPages((flying) => {
      setArriving(flying);
      setDocView(v);
    });
    void flight?.then(() => setArriving(false));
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

  const place = screen === 'edit' || screen === 'merge' ? 'project' : screen === 'project' && !project ? 'compare' : screen;
  const editing = screen === 'edit' && project && working?.projectId === project.id ? working : null;
  const editBase = editing ? project?.drafts.find((d) => d.id === editing.baseId) : undefined;
  // Review's back button, and the editor's (the same screen in its other mode): where Review was opened from.
  const reviewBack =
    reviewFrom === 'activity'
      ? { label: 'Activity', onBack: () => setScreen('activity') }
      : { label: project?.name ?? 'Home', onBack: () => (setTab('home'), setScreen('project')) };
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
              onOpenPair={(a, b, block) => openPair(project, a, b, block)}
              onContinue={(baseId) => continueDraft(project, baseId)}
              onCombine={() => setScreen('merge')}
              onSetDraft={(id, info) => setDraftInfo(project, id, info)}
              onRestore={(paragraph, text) => restoreWording(project, paragraph, text)}
              onSetDate={(draftId, iso) => setDraftDate(project, draftId, iso)}
              onReview={() => showTab('review')}
              onAddDraft={() => growToCompare(project)}
              onCompareExisting={() => compareExisting(project)}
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
              onNewDraft={(at) => editDraft(project, reviewing.revisedId, at)}
              numbers={(() => {
                const o = project.drafts.findIndex((d) => d.id === reviewing.originalId);
                const r = project.drafts.findIndex((d) => d.id === reviewing.revisedId);
                return o >= 0 && r >= 0 ? { original: o + 1, revised: r + 1 } : undefined;
              })()}
              handoff={handoff}
              resuming={
                (working?.projectId === project.id && working.baseId === reviewing.revisedId) ||
                !!project.inProgress?.some((w) => w.baseId === reviewing.revisedId)
              }
              back={reviewBack}
              arriving={arriving}
            />
          ) : null}
        </main>
      ) : editing && editBase && project ? (
        <main className="screen project-screen">
          <DraftEditor
            key={`${editing.projectId}:${editing.baseId}`}
            base={editBase}
            baseNumber={project.drafts.indexOf(editBase) + 1}
            drafts={project.drafts}
            projectName={project.name}
            number={project.drafts.length + 1}
            name={editing.name}
            initial={editing.paragraphs}
            saved={project.inProgress?.find((w) => w.baseId === editing.baseId) ?? null}
            back={reviewBack}
            handoff={handoff}
            onRename={(name) => setWorking((w) => w && { ...w, name })}
            onChange={(paragraphs) => setWorking((w) => w && { ...w, paragraphs })}
            onReview={(at) => {
              setHandoff(at);
              setScreen('project');
            }}
            onDiscard={() => {
              setProjects((ps) => dropProgress(ps, project.id, editing.baseId));
              setWorking(null);
              setScreen('project');
            }}
            onSave={(paragraphs) => saveProgress(project, editing, paragraphs)}
            onFinish={(paragraphs) => finishWorking(project, editing, paragraphs)}
          />
        </main>
      ) : screen === 'merge' && project ? (
        <MergePage
          key={project.id}
          project={project}
          onBack={() => (setTab('home'), setScreen('project'))}
          onOpen={(baseId, paragraphs) => editWith(project, baseId, paragraphs, null)}
        />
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
                Compare Drafts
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
          project={addTo !== null ? (projects.find((p) => p.id === addTo) ?? null) : null}
          existing={(() => {
            const p = existing ? projects.find((x) => x.id === addTo) : undefined;
            return p
              ? { project: p, onSet: setDrafts, onSetDate: (id: number, iso: string) => setDraftDate(p, id, iso), onOpenPair: (a: ProjectDraft, b: ProjectDraft) => openPair(p, a, b) }
              : null;
          })()}
        />
      )}
    </>
  );
}
