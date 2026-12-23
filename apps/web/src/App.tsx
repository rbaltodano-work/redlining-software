// One space at three distances, rather than a screen per task (docs/decisions.md, "The workspace"):
//
//   Shelf   Home: every project, each a pile of its drafts
//   Table   one project: its drafts in a row as pages, each round's changes drawn between them
//   Desk    one draft on the page
//
// The bar at the top says where you are and is the way back out. On the Desk the same draft, in the same place, is
// looked at through one of four lenses: Read (the draft as it is), Triage (its changes as a deck of cards, to sort
// before reading), Compare (marked up against any earlier draft; the one before it unless another is picked) and
// Write (changed into the next draft). There is no Compare page and no
// upload step: a draft joins a project by being dropped on it, and is compared with the one before it from then on.
// Projects are kept in this browser (store.ts).
import { carryComments, clauseLabel, newCommentId, respondTo, type Paragraph } from '@redline/diff-core';
import { A4, DocxReadError, findDocumentDate, readDocx } from '@redline/docx';
import { Upload } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { flushSync } from 'react-dom';
import type { EditComments } from './components/Comments.tsx';
import { DraftEditor } from './components/DraftEditor.tsx';
import { MergePage } from './components/MergePage.tsx';
import type { DocLayout } from './components/Pages.tsx';
import { ReviewPage } from './components/ReviewPage.tsx';
import type { OpenDraftAt } from './components/HistoryTools.tsx';
import { READING_LINE, type Anchor, type Lens, type LensHandle } from './components/SidePanel.tsx';
import { flyPages } from './components/pageFlight.ts';
import { SettingsPage } from './components/SettingsPage.tsx';
import { shortName } from './components/TimelinePage.tsx';
import { Notice, formatCount, titleCase } from './components/ui.tsx';
import { AgainstPicker } from './components/workspace/AgainstPicker.tsx';
import { closeUp, goThen } from './components/workspace/depart.ts';
import type { DraftActs } from './components/workspace/DraftActions.tsx';
import { Chooser, type ChooserDraft } from './components/workspace/Chooser.tsx';
import { isPhone } from './breakpoints.ts';
import { UNDER_PAGE, zoom } from './components/workspace/zoom.ts';
import { ReadView } from './components/workspace/ReadView.tsx';
import { TriageView } from './components/workspace/TriageView.tsx';
import { NewProject } from './components/workspace/NewProject.tsx';
import { Shelf } from './components/workspace/Shelf.tsx';
import { Table } from './components/workspace/Table.tsx';
import { LensSwitch, TopBar, type Crumb } from './components/workspace/TopBar.tsx';
import { redlineOf, roundsOf } from './components/workspace/rounds.ts';
import { deleteDraft, deleteProject, moveDraft, renumbered, type Work } from './drafts.ts';
import { fillPlaces, inGivenOrder, inNameOrder, movePlace, NO_DRAFTS, withRoom, type Places } from './draftOrder.ts';
import {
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
  type TriageMark,
} from './model.ts';
import { sampleLayout, sampleOriginal, sampleRevised } from './samples.ts';
import { sampleRevision } from './sampleRevision.ts';
import { load, save, type Saved } from './store.ts';

/** Wider than this, there's room for both drafts beside the list of changes, so a comparison opens side by side. */
const WIDE = 1920;
const openingView = (): DocView => (window.innerWidth > WIDE ? 'side' : 'stack');

/** The reviewer's name until there are accounts. */
const CURRENT_USER = 'You';
/** The chooser in front of the Desk (Chooser.tsx): a trial (owner's call, 2026-12-17). A draft that arrives or is
 *  picked on the Table opens on it, to choose Read, Triage, Compare or Write. Set to false to go straight to the Desk
 *  (Compare, or Read for a first draft), as before; the lens switch is the same either way. */
const SHOW_CHOOSER = true;

type Screen = 'shelf' | 'new' | 'table' | 'choose' | 'desk' | 'merge' | 'settings';

/** The next draft being written in the editor: changes to one of a project's drafts, kept until saved or discarded. */
interface WorkingDraft {
  projectId: number;
  /** The draft it was started from. */
  baseId: number;
  name: string;
  paragraphs: Paragraph[];
}

const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** How often a save that failed is tried again. */
const SAVE_RETRY = 5000;
const nextId = (items: { id: number }[]) => items.reduce((m, x) => Math.max(m, x.id), 0) + 1;

/** A draft's date: the one its text gives, else when Word last saved it, else the file's own date. */
function dateOf(doc: Parameters<typeof findDocumentDate>[0], saved: { modified?: string } | undefined, fileMs?: number): DraftDate {
  const found = findDocumentDate(doc);
  if (found) return { iso: found.date, source: 'document', text: found.text };
  if (saved?.modified) return { iso: saved.modified, source: 'saved' };
  return { iso: toIso(fileMs ?? Date.now()), source: 'file' };
}

async function readDraft(file: File): Promise<Draft> {
  const doc = readDocx(new Uint8Array(await file.arrayBuffer()));
  const layout: DocLayout = { font: doc.font, page: doc.page ?? A4, spacing: doc.spacing };
  return { name: file.name.replace(/\.docx$/i, ''), doc, layout, date: dateOf(doc.paragraphs, doc.saved, file.lastModified) };
}

/** Reads what is kept in this browser, then opens the app with it: nothing can be started or dropped before then, as a
 *  project made that early would be lost when the saved ones arrived. */
export function App() {
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => {
    void load().then(setSaved);
  }, []);
  if (saved) return <Workspace saved={saved} />;
  // Usually gone before it is seen. Files let go here are refused, or the browser would open them in Redline's place.
  const refuse = (e: DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'none';
  };
  return (
    <div className="ws" onDragOver={refuse} onDrop={refuse}>
      <header className="ws-bar" />
      <p className="ws-opening" role="status">
        Opening your projects…
      </p>
    </div>
  );
}

function Workspace({ saved }: { saved: Saved }) {
  const [projects, setProjects] = useState(saved.projects);
  // Every comparison of two drafts that has been opened, with how far its reading got.
  const [runs, setRuns] = useState(saved.runs);
  const [screen, setScreen] = useState<Screen>('shelf');
  /** Where Settings was opened from, to go back to. */
  const [before, setBefore] = useState<Screen>('shelf');
  const [projectId, setProjectId] = useState<number | null>(null);
  const project = projects.find((p) => p.id === projectId) ?? null;

  // The Desk: the draft on the page, the draft it is compared against (the one before it, unless picked), the lens.
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [baseline, setBaseline] = useState<number | 'prev'>('prev');
  const [lens, setLens] = useState<Lens>('compare');
  // The lens being changed to while the one on screen leaves, so the switch moves to it at the press.
  const [headed, setHeaded] = useState<Lens | null>(null);
  // Stacked or side by side, in Compare: the view last used, so the next comparison opens in it.
  const [docView, setDocView] = useState<DocView>(openingView);
  // While the thumbnail grows into side by side, or shrinks back (pageFlight.ts).
  const [arriving, setArriving] = useState(false);
  // The next draft as typed; kept in the browser by the editor's own saving (the project's inProgress).
  const [working, setWorking] = useState<WorkingDraft | null>(null);
  // Changing lens or draft: where the reader was, for what comes next to open at, quietly. Read as it mounts and then
  // cleared, so any other way onto the Desk plays the full entrance.
  const [handoff, setHandoff] = useState<Anchor | null>(null);
  const lensRef = useRef<LensHandle | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  /** How many drafts are held over the window, or were let go and are being read. */
  const [holding, setHolding] = useState(1);
  // The New Project page: its drafts, and whether the reviewer has put them in order themselves.
  const [starting, setStarting] = useState<{ places: Places; placed: boolean }>({ places: NO_DRAFTS, placed: false });
  // It starts afresh each time it is come to from Home.
  useEffect(() => {
    if (screen !== 'new' && screen !== 'settings') setStarting({ places: NO_DRAFTS, placed: false });
  }, [screen]);
  // Files let go over it, still being read; Home still showing under it; and files held over Home taken away again.
  const [reading, setReading] = useState(false);
  const [under, setUnder] = useState(false);
  const [unasked, setUnasked] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  // Kept in this browser: read once (App), then written a moment after each change.
  const kept = useRef<Saved | null>(saved);
  // What the browser has confirmed it wrote, so "Saved" is only said of that; and whether the last write failed.
  const [storedProjects, setStoredProjects] = useState(saved.projects);
  const [saveFailed, setSaveFailed] = useState(false);
  const [failureSeen, setFailureSeen] = useState(false);
  const attempt = useRef(0);
  const store = useRef(async (state: Parameters<typeof save>[0]) => {
    const n = ++attempt.current;
    const ok = await save(state);
    // A later write is under way: it has all of this one's work, and its answer is the one that counts.
    if (n !== attempt.current) return;
    setSaveFailed(!ok);
    if (ok) {
      setStoredProjects(state.projects);
      setFailureSeen(false);
    }
  });
  // What is still to be written. Everything is copied out to be saved, so it waits for a quiet moment.
  const unsaved = useRef<Parameters<typeof save>[0] | null>(null);
  useEffect(() => {
    // As it was loaded: nothing to write, and writing it could undo what another tab has saved since.
    if (kept.current?.projects === projects && kept.current.runs === runs) return;
    kept.current = null;
    unsaved.current = { projects, runs };
    const write = () => {
      if (unsaved.current) void store.current(unsaved.current);
      unsaved.current = null;
    };
    // With the tab hidden (perhaps closing), at once: the editor saves its draft then.
    if (document.visibilityState === 'hidden') return write();
    let idle = 0;
    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(write, { timeout: 700 });
      else write();
    }, 300);
    const onHide = () => document.visibilityState === 'hidden' && write();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearTimeout(timer);
      if (idle) window.cancelIdleCallback(idle);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [projects, runs]);
  const latestProjects = useRef(projects);
  latestProjects.current = projects;
  const latestRuns = useRef(runs);
  latestRuns.current = runs;
  // Not saved: tried again until it is, and the browser asks before the tab is closed.
  useEffect(() => {
    if (!saveFailed) return;
    const again = window.setInterval(() => void store.current({ projects, runs }), SAVE_RETRY);
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => {
      clearInterval(again);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, [saveFailed, projects, runs]);

  // ------------------------------------------------------------------ the Desk's state, worked out

  const drafts = project?.drafts ?? [];
  const subject = drafts.find((d) => d.id === subjectId) ?? drafts.at(-1) ?? null;
  const at = subject ? drafts.indexOf(subject) : -1;
  // Compared against an earlier draft only: the page shows the later of the two, marked up.
  const picked = baseline === 'prev' ? undefined : drafts.find((d) => d.id === baseline);
  const against = subject ? (picked && drafts.indexOf(picked) < at ? picked : (drafts[at - 1] ?? null)) : null;
  const writingHere = !!(project && subject && working?.projectId === project.id && working.baseId === subject.id);
  const lensNow: Lens = lens === 'write' ? (writingHere ? 'write' : 'read') : (lens === 'compare' || lens === 'triage') && !against ? 'read' : lens;
  const run = subject && against ? (runs.find((r) => r.originalId === against.id && r.revisedId === subject.id) ?? null) : null;

  // A pair looked at through Compare or Triage for the first time becomes a comparison, so its progress can be kept.
  useEffect(() => {
    if (screen !== 'desk' || (lensNow !== 'compare' && lensNow !== 'triage') || !project || !subject || !against || run) return;
    setRuns((rs) => (rs.some((r) => r.originalId === against.id && r.revisedId === subject.id) ? rs : [...rs, newRun(nextId(rs), project.id, against, subject)]));
  }, [screen, lensNow, project, subject, against, run]);

  // Kept until there is something to open with it: a pair compared for the first time is drawn a render later.
  const waiting = screen === 'desk' && (lensNow === 'compare' || lensNow === 'triage') && !run;
  useEffect(() => {
    if (handoff && !waiting) setHandoff(null);
  }, [screen, lens, subjectId, baseline, waiting]); // eslint-disable-line react-hooks/exhaustive-deps

  const stage = useRef<HTMLElement>(null);
  /** What was on screen before this, for the Table: the draft whose page is flying home to it. */
  const shown = useRef<{ screen: Screen; subject: number | null } | null>(null);
  useLayoutEffect(() => {
    shown.current = { screen, subject: subject?.id ?? null };
  }, [screen, subject?.id]);
  // Gone elsewhere before the change was through: the switch says what is on screen again.
  useEffect(() => setHeaded(null), [screen, subject?.id, lensNow]);
  // Another pair of drafts picked in Compare: until it is left, the thumbnail beside the page is out already.
  const inPlace = useRef(false);
  useEffect(() => {
    inPlace.current = false;
  }, [screen, lensNow]);

  function newRun(id: number, projectId: number, original: ProjectDraft, revised: ProjectDraft): Run {
    return { id, projectId, originalId: original.id, revisedId: revised.id, author: CURRENT_USER, notes: [], seen: [], at: null, redline: redlineOf(original.doc, revised.doc), original, revised, comparedAt: new Date() };
  }

  // ------------------------------------------------------------------ moving about

  function openShelf() {
    zoom(() => setScreen('shelf'));
  }

  /** From Compare to its project, the draft compared with goes home with the one on the page: its own page in the row, or in
   * the Record's pile. */
  const goesHome = (id: number | undefined) => (screen === 'desk' && lensNow === 'compare' && against && id === project?.id ? `d-${against.id}` : undefined);

  /** A project's pages, by the names they fly under (zoom.ts). */
  const pagesOf = (id: number) => projects.find((p) => p.id === id)?.drafts.map((d) => `d-${d.id}`) ?? [];

  function openTable(id: number) {
    zoom(
      () => {
        setProjectId(id);
        setScreen('table');
      },
      undefined,
      goesHome(id),
      pagesOf(id),
    );
  }

  /** A draft onto the Desk: compared with the one before it, or read if it is the first. With the chooser on, it
   * opens there first, to pick the lens. */
  function openDraft(p: Project, draft: ProjectDraft, how?: Lens) {
    const toChooser = SHOW_CHOOSER && !how;
    zoom(() => {
      setProjectId(p.id);
      setSubjectId(draft.id);
      setBaseline('prev');
      setLens(how ?? 'compare');
      setDocView(openingView());
      setScreen(toChooser ? 'choose' : 'desk');
    }, toChooser ? `d-${draft.id}` : undefined);
  }

  /** From a clause's wording in one draft, on the Record: the draft's page, wherever it has got to on its way from the
   * pile, grows into the draft in Compare, at that clause, which is lit gold and fades: the marks the entry showed, in
   * the whole draft. The draft before it comes out of the pile with it, to its place beside the page. Always stacked, so the one page grows into one page. The first draft, with nothing before it, opens
   * in Read. */
  function openAt(p: Project, draft: ProjectDraft, { block, ...at }: Parameters<OpenDraftAt>[1]) {
    const before = p.drafts[p.drafts.indexOf(draft) - 1];
    const compared = before !== undefined && block !== undefined;
    zoom(() => {
      if (compared) openChange(p, before, draft, block);
      setHandoff({ ...at, offset: Math.round(window.innerHeight * READING_LINE), found: true });
      setProjectId(p.id);
      setSubjectId(draft.id);
      setBaseline('prev');
      setLens(compared ? 'compare' : 'read');
      setDocView('stack');
      setScreen('desk');
    }, `d-${draft.id}`, compared ? `d-${before.id}` : undefined);
  }

  /** Another draft in front on the chooser, against the one before it, as a draft opened from the Table is. */
  function pickOnChooser(draft: ProjectDraft) {
    setSubjectId(draft.id);
    setBaseline('prev');
    setLens('compare');
    setDocView(openingView());
  }

  /** From the chooser onto the Desk, through the lens chosen. */
  function choose(to: Lens) {
    if (!project || !subject) return;
    if ((to === 'compare' || to === 'triage') && !against) return;
    zoom(() => {
      if (to === 'write') startWriting(project, subject.id);
      setHandoff(null);
      setLens(to);
      setScreen('desk');
    });
  }

  /** The comparisons with that of two drafts among them, made here if it hasn't been. */
  const withRun = (rs: Run[], p: Project, original: ProjectDraft, revised: ProjectDraft) =>
    rs.some((r) => r.originalId === original.id && r.revisedId === revised.id) ? rs : [...rs, newRun(nextId(rs), p.id, original, revised)];

  /** Marks a change as the one open, and read, in the comparison of two drafts, which is made here if it hasn't been. */
  function openChange(p: Project, original: ProjectDraft, revised: ProjectDraft, block: number) {
    setRuns((rs) => {
      const list = withRun(rs, p, original, revised);
      return list.map((r) => (r.originalId === original.id && r.revisedId === revised.id ? { ...r, at: block, seen: r.seen.includes(block) ? r.seen : [...r.seen, block] } : r));
    });
  }

  /** Two drafts compared on the Desk, at one of the changes if `block` is given. From the line between them in the row, or a
   * link on the Record, both pages fly to their places there, as from a clause's wording (openAt). */
  function openPair(p: Project, a: ProjectDraft, b: ProjectDraft, block?: number) {
    const [original, revised] = p.drafts.indexOf(a) <= p.drafts.indexOf(b) ? [a, b] : [b, a];
    zoom(() => {
      if (block !== undefined) openChange(p, original, revised, block);
      // Made now rather than a render later, so its pages are up for the others to fly to.
      else setRuns((rs) => withRun(rs, p, original, revised));
      setProjectId(p.id);
      setSubjectId(revised.id);
      setBaseline(p.drafts[p.drafts.indexOf(revised) - 1] === original ? 'prev' : original.id);
      setLens('compare');
      setDocView(openingView());
      setScreen('desk');
    }, ...(isPhone() ? [] : [`d-${revised.id}`, `d-${original.id}`]));
  }

  /** Another draft on the page (`[` and `]`), at the paragraph the reader was at. Leaving the Write lens goes to Compare. */
  function pickSubject(id: number) {
    inPlace.current = lensNow === 'compare';
    setHandoff(lensRef.current?.anchor() ?? null);
    setSubjectId(id);
    setBaseline('prev');
    if (lens === 'write') setLens('compare');
  }

  /** Compares against another draft. One later than the draft on the page takes its place, compared against it. */
  function pickBaseline(id: number) {
    if (!subject || id === subject.id) return;
    inPlace.current = lensNow === 'compare';
    setHandoff(lensRef.current?.anchor() ?? null);
    if (drafts.findIndex((d) => d.id === id) > at) {
      setBaseline(subject.id);
      setSubjectId(id);
    } else {
      setBaseline(id);
    }
    setLens('compare');
  }

  // The place the lens on screen was opened at (swapTools), and how far its page was scrolled then.
  const held = useRef<{ view: Element; where: Anchor; scroll: number } | null>(null);
  const deskScroll = () => [...(stage.current?.querySelectorAll('.doc-desk, .editor-desk') ?? [])].at(-1)?.scrollTop ?? 0;

  /**
   * Between Read, Compare and Write: the page stays where it is, and what differs (the panel, the marks on the page, the
   * bar at its foot) goes out, then the other lens's comes in (app.css .review.leaving, .review.quiet). `go` opens the
   * next lens where the reader was. Not scrolled since the last such change, that is the same place as then, so going
   * back and forth never drifts (Write has no gaps between pages, so near one the paragraph at the reading line differs
   * from lens to lens).
   */
  function swapTools(to: Lens, go: (where: Anchor | null) => void) {
    const view = lensRef.current;
    if (!view) return go(null);
    // Compare side by side: the other draft is made small first, then goes under the page as the thumbnail does.
    const from = stage.current?.firstElementChild;
    const folded = view.fold?.();
    if (folded) return void folded.then(() => stage.current?.firstElementChild === from && swapTools(to, go));
    // What Read and Compare both show (the paragraph numbers, the draft's name) doesn't blink between them.
    if (stage.current) stage.current.dataset.swap = lensNow !== 'write' && to !== 'write' ? 'marks' : 'all';
    view.leave((now) => {
      const h = held.current;
      const same = h && h.view === stage.current?.firstElementChild && Math.abs(deskScroll() - h.scroll) <= 1;
      const where = same ? h.where : now;
      // Drawn at once, so how far it is scrolled can be read. Compare opens with the thumbnail, on a wide window too: side by
      // side the page would jump aside.
      flushSync(() => {
        if (to === 'compare') setDocView('stack');
        go(where);
      });
      const next = stage.current?.firstElementChild;
      held.current = where && next ? { view: next, where, scroll: deskScroll() } : null;
    });
  }

  /** Changes lens: what belongs to the lens on screen leaves first, then the next opens where the reader was. Between
   * Read, Compare and Write the page itself stays put throughout (swapTools). */
  function switchLens(to: Lens) {
    // One change at a time: a lens on its way out ignores a second (SidePanel's useLeave).
    if (!project || !subject || to === lensNow || headed) return;
    const go = (where: Anchor | null) => {
      setHandoff(where);
      if (to === 'write') startWriting(project, subject.id);
      setLens(to);
      setHeaded(null);
    };
    // To and from Triage the page flies, as it does from the chooser: Triage's thumbnail grows into the page, and
    // shrinks back over the title.
    if (lensNow === 'triage' || to === 'triage') {
      const where = lensRef.current?.anchor() ?? null;
      return zoom(() => go(where), undefined, lensNow === 'compare' ? UNDER_PAGE : undefined);
    }
    setHeaded(to);
    swapTools(to, go);
  }

  function select(runId: number, block: number) {
    setRuns((rs) => rs.map((r) => (r.id === runId ? { ...r, at: block, seen: r.seen.includes(block) ? r.seen : [...r.seen, block] } : r)));
  }

  /** Triage: changes passed as fine or flagged (with a note), or taken back (null). Kept apart from what was read. */
  function markTriage(runId: number, blocks: number[], mark: TriageMark['mark'] | null, note?: string) {
    setRuns((rs) =>
      rs.map((r) => {
        if (r.id !== runId) return r;
        const was = r.triage ?? [];
        // Only its note changed: it keeps its place, as the marks are in the order they were made (Triage opens the latest).
        if (mark && blocks.every((b) => was.some((m) => m.block === b && m.mark === mark))) {
          return { ...r, triage: was.map((m) => (blocks.includes(m.block) ? { block: m.block, mark, ...(note && { note }) } : m)) };
        }
        const kept = was.filter((m) => !blocks.includes(m.block));
        return { ...r, triage: mark ? [...kept, ...blocks.map((block) => ({ block, mark, ...(note && { note }) }))] : kept };
      }),
    );
  }

  /**
   * From Triage's issues list to Write: the next draft from the later one, with the changes pushed back taken back
   * out and the rest kept (respondTo). Replaces a next draft already being written from it (the list asks first).
   */
  function respond(p: Project, r: Run, baseId: number) {
    const back = (r.triage ?? []).filter((m) => m.mark === 'flag').map((m) => m.block);
    const paragraphs = respondTo(r.redline.blocks, r.original.doc, r.revised.doc, back);
    const saved = p.inProgress?.find((w) => w.baseId === baseId);
    const name = (working?.projectId === p.id && working.baseId === baseId ? working.name : saved?.name) ?? `${titleCase(p.name)} – Draft ${p.drafts.length + 1}`;
    const go = () => {
      setWorking({ projectId: p.id, baseId, name, paragraphs });
      setHandoff(null);
      setLens('write');
    };
    zoom(go);
  }

  /** From Triage to Compare, at a flagged change, to read it properly: opening it there counts as reading it. */
  function readFlagged(runId: number, block: number) {
    const go = () => {
      select(runId, block);
      setHandoff(null);
      setLens('compare');
    };
    zoom(go);
  }

  /** Changes Compare's view: the thumbnail beside the page grows into place side by side, and back. */
  function setView(v: DocView, quick = false) {
    if (v === docView) return null;
    delete stage.current?.dataset.swap;
    const flight = flyPages((flying) => {
      setArriving(flying);
      setDocView(v);
    }, quick);
    return flight?.then(() => setArriving(false)) ?? null;
  }

  // ------------------------------------------------------------------ drafts joining a project

  /** The drafts in Word files. Says so of any that can't be read, and leaves it out. */
  async function readFiles(files: File[]): Promise<Draft[]> {
    setNotice(null);
    const read: Draft[] = [];
    for (const f of files) {
      if (!/\.docx$/i.test(f.name)) {
        setNotice(`“${f.name}” isn’t a Word document. Drafts are .docx files.`);
        continue;
      }
      try {
        read.push(await readDraft(f));
      } catch (err) {
        setNotice(err instanceof DocxReadError ? `“${f.name}”: ${err.message}` : `“${f.name}” couldn’t be opened. Try saving it again in Word as a .docx.`);
      }
    }
    return read;
  }

  /** Drafts read from files, added to a project (a new one, named after the first, when `p` is null), and opened. */
  async function addFiles(files: File[], p: Project | null) {
    const read = await readFiles(files);
    if (read.length) addDrafts(read, p?.id ?? null);
  }

  /** Files for the New Project page: chosen for a place, or for new ones after the last; or dropped (null), in order, wherever
   * there is room. Says whether any could be read. */
  async function addPlaces(files: File[], place: number | null) {
    const read = await readFiles(files);
    setReading(false);
    if (!read.length) return false;
    setStarting(({ places, placed }) =>
      place === null
        ? { places: fillPlaces(places, read, placed), placed }
        : { places: place < places.length ? places.map((d, i) => (i === place ? read[0]! : d)) : [...places, ...inNameOrder(read)], placed: true },
    );
    return true;
  }

  /** Files let go over Home or the New Project page, which they fill: already up over Home, it is now the page. */
  function dropDrafts(files: File[]) {
    // Until they are read, the places put there for them stay.
    setReading(true);
    setHolding(files.filter((f) => /\.docx$/i.test(f.name)).length || 1);
    if (screen === 'shelf') {
      setUnder(true);
      window.setTimeout(() => setUnder(false), 450);
      setScreen('new');
    }
    void addPlaces(files, null);
  }

  /** A draft taken off the New Project page: its place stays, empty. */
  const clearPlace = (at: number) =>
    setStarting(({ places, placed }) => ({ places: places.map((d, i) => (i === at ? null : d)), placed }));

  /** An empty place past the first two, taken away. */
  const removePlace = (at: number) => setStarting(({ places, placed }) => ({ places: places.filter((_, i) => i !== at), placed }));

  /** Changes the drafts in a place and the one before it. */
  const swapPlaces = (at: number) => setStarting(({ places }) => ({ places: places.map((d, i) => (i === at ? places[at - 1]! : i === at - 1 ? places[at]! : d)), placed: true }));

  /** Puts the draft in one place in another, those between moving over. */
  const carryPlace = (from: number, to: number) => setStarting(({ places }) => ({ places: movePlace(places, from, to), placed: true }));

  /** The New Project page's drafts, as a project in the order they stand in: two straight into Compare, their pages flying to
   * their places there, as from the project's row (openPair); more onto the Table, each page to its place in the row. One on
   * its own opens as any first draft does. */
  function startProject() {
    const list = starting.places.filter((d) => d !== null);
    if (list.length < 2) return void (list.length && addDrafts(list, null));
    const all = latestProjects.current;
    const drafts = inGivenOrder(list, nextId(all.flatMap((p) => p.drafts)), Date.now());
    const p: Project = { id: nextId(all), name: projectName(list[0]!.name), drafts };
    if (drafts.length > 2)
      return zoom(
        () => {
          setProjects((ps) => [...ps, p]);
          setProjectId(p.id);
          setSubjectId(drafts.at(-1)!.id);
          setBaseline('prev');
          setScreen('table');
        },
        undefined,
        undefined,
        drafts.map((d) => `d-${d.id}`),
      );
    const [original, revised] = drafts as [ProjectDraft, ProjectDraft];
    zoom(() => {
      setProjects((ps) => [...ps, p]);
      // Made now rather than a render later, as openPair's is.
      setRuns((rs) => withRun(rs, p, original, revised));
      setProjectId(p.id);
      setSubjectId(revised.id);
      setBaseline('prev');
      setLens('compare');
      setDocView(openingView());
      setHandoff(null);
      setScreen('desk');
    }, ...(isPhone() ? [] : [`d-${revised.id}`, `d-${original.id}`]));
  }

  function addDrafts(read: Draft[], toProject: number | null) {
    const all = latestProjects.current;
    let ids = nextId(all.flatMap((p) => p.drafts));
    const now = Date.now();
    const added: ProjectDraft[] = read.map((d, k) => ({ ...d, id: ids++, addedAt: new Date(now + k).toISOString() }));
    const target = toProject === null ? undefined : all.find((p) => p.id === toProject);
    // A draft being written that still has the name it was given ("… – Draft 3") moves up with the count, so
    // it never shares a number with a draft that arrived while it was on the go.
    const was = target && `${titleCase(target.name)} – Draft ${target.drafts.length + 1}`;
    const renamed = target && `${titleCase(target.name)} – Draft ${target.drafts.length + added.length + 1}`;
    const proj: Project = target
      ? {
          ...target,
          drafts: sortDrafts([...target.drafts, ...added]),
          ...(target.inProgress ? { inProgress: target.inProgress.map((w) => (w.name === was ? { ...w, name: renamed! } : w)) } : {}),
        }
      : { id: nextId(all), name: projectName(read[0]!.name), drafts: sortDrafts(added) };
    if (target) setWorking((cur) => (cur?.projectId === target.id && cur.name === was ? { ...cur, name: renamed! } : cur));
    // Onto the Desk at the newest of those added: its changes since the draft before it, or the draft itself.
    const newest = sortDrafts(added).at(-1)!;
    zoom(() => {
      setProjects((ps) => (target ? ps.map((p) => (p.id === proj.id ? proj : p)) : [...ps, proj]));
      setProjectId(proj.id);
      setSubjectId(newest.id);
      setBaseline('prev');
      setLens('compare');
      setDocView(openingView());
      setScreen(SHOW_CHOOSER ? 'choose' : 'desk');
    }, SHOW_CHOOSER ? `d-${newest.id}` : undefined, undefined, []);
  }

  function loadSamples() {
    addDrafts(
      [
        { name: 'Equipment lease – draft 1', doc: sampleOriginal, layout: sampleLayout, sample: true, date: dateOf(sampleOriginal.paragraphs, undefined) },
        { name: 'Equipment lease – draft 2', doc: sampleRevised, layout: sampleLayout, sample: true, date: dateOf(sampleRevised.paragraphs, undefined) },
      ],
      null,
    );
  }

  /** A made-up next draft for a project, for trying things out. */
  function addSample(p: Project) {
    const latest = p.drafts.at(-1);
    if (latest) addDrafts([sampleRevision(latest, `${p.name || 'Sample'} – sample draft ${p.drafts.length + 1}`)], p.id);
  }

  // ------------------------------------------------------------------ writing the next draft

  /** The working copy of the next draft from one of the project's drafts: the one under way, else the one saved, else its text. */
  function startWriting(p: Project, baseId: number) {
    const base = p.drafts.find((d) => d.id === baseId);
    if (!base) return;
    if (working?.projectId === p.id && working.baseId === baseId) return;
    const saved = p.inProgress?.find((w) => w.baseId === baseId);
    setWorking({ projectId: p.id, baseId, name: saved?.name ?? `${titleCase(p.name)} – Draft ${p.drafts.length + 1}`, paragraphs: saved?.paragraphs ?? base.doc.paragraphs });
  }

  /** Onto the Desk in the Write lens, from a draft of the project (the Table, the Read lens). */
  function write(p: Project, baseId: number) {
    const onDesk = screen === 'desk' && project?.id === p.id;
    const go = (where: Anchor | null) => {
      setHandoff(where);
      startWriting(p, baseId);
      setProjectId(p.id);
      setSubjectId(baseId);
      setLens('write');
      setScreen('desk');
    };
    if (onDesk && subject?.id === baseId) swapTools('write', go);
    else if (onDesk) go(null);
    else zoom(() => go(null));
  }

  /**
   * The editor on a draft of the project with text already changed from it (wording put back from an earlier draft,
   * or two markups combined): the working copy, opened at `where`.
   */
  function writeWith(p: Project, baseId: number, paragraphs: Paragraph[], where: Anchor | null) {
    const saved = p.inProgress?.find((w) => w.baseId === baseId);
    const name = (working?.projectId === p.id && working.baseId === baseId ? working.name : saved?.name) ?? `${titleCase(p.name)} – Draft ${p.drafts.length + 1}`;
    zoom(() => {
      setWorking({ projectId: p.id, baseId, name, paragraphs });
      setHandoff(where);
      setProjectId(p.id);
      setSubjectId(baseId);
      setLens('write');
      setScreen('desk');
    });
  }

  /**
   * Puts back one paragraph's wording as an earlier draft had it (a clause opened on the Record): the editor on the latest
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
    let i = current.findIndex((q) => q.text === was);
    if (i === -1) i = Math.min(paragraph, current.length - 1);
    const old = current[i];
    // The clause keeps the number it has now: the wording comes back, not an old place in the draft.
    const number = old && clauseLabel(old.text);
    const put = number && clauseLabel(text) ? number + text.slice(clauseLabel(text).length) : text;
    const paragraphs = current.map((q, k) => (k === i ? { text: put, ...(old?.align && { align: old.align }) } : q));
    writeWith(p, latest.id, carryComments(current, paragraphs).paragraphs, { index: i, text: put, offset: 160 });
  }

  /** Keeps the editor's text as the project's draft in progress (replacing the one saved before). */
  function saveProgress(p: Project, w: WorkingDraft, paragraphs: Paragraph[]) {
    const kept: DraftInProgress = { baseId: w.baseId, name: w.name.trim() || `Draft ${p.drafts.length + 1}`, paragraphs, savedAt: new Date().toISOString() };
    setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, inProgress: [...(x.inProgress ?? []).filter((d) => d.baseId !== w.baseId), kept] } : x)));
    setWorking((cur) => (cur?.projectId === p.id && cur.baseId === w.baseId ? { ...cur, name: kept.name, paragraphs } : cur));
  }

  const dropProgress = (list: Project[], id: number, baseId: number) =>
    list.map((x) => (x.id === id && x.inProgress ? { ...x, inProgress: x.inProgress.filter((d) => d.baseId !== baseId) } : x));

  /** Finishes the draft: the editor's text becomes the project's newest draft, dated today, compared with the one it changed. */
  function finishWorking(p: Project, w: WorkingDraft, paragraphs: Paragraph[]) {
    const base = p.drafts.find((d) => d.id === w.baseId);
    if (!base) return;
    const draft: ProjectDraft = {
      name: w.name.trim() || `Draft ${p.drafts.length + 1}`,
      doc: { paragraphs },
      layout: base.layout,
      date: { iso: toIso(Date.now()), source: 'written' },
      id: nextId(projects.flatMap((x) => x.drafts)),
      addedAt: new Date().toISOString(),
    };
    const next = sortDrafts([...p.drafts, draft]);
    setProjects((ps) => dropProgress(ps, p.id, w.baseId).map((x) => (x.id === p.id ? { ...x, drafts: next } : x)));
    setWorking(null);
    setSubjectId(draft.id);
    setBaseline(next[next.indexOf(draft) - 1] === base ? 'prev' : base.id);
    setLens('compare');
    setDocView(openingView());
  }

  // ------------------------------------------------------------------ what is known about a project and its drafts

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

  /** A draft's comments added to, answered, resolved or deleted. The comparisons it is in hold it too. */
  function editComments(p: Project, draftId: number, edit: Parameters<EditComments>[0]) {
    const was = latestProjects.current.find((x) => x.id === p.id)?.drafts.find((d) => d.id === draftId);
    if (!was) return;
    const { paragraphs } = was.doc;
    const now: ProjectDraft = { ...was, doc: { ...was.doc, paragraphs: edit(paragraphs, newCommentId(paragraphs)) } };
    setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, drafts: x.drafts.map((d) => (d.id === draftId ? now : d)) } : x)));
    // In whichever project: a comparison is kept when its drafts are in two (moveDraft).
    setRuns((rs) =>
      rs.map((r) => (r.revisedId === draftId ? { ...r, revised: now } : r.originalId === draftId ? { ...r, original: now } : r)),
    );
  }

  function setDraftDate(p: Project, draftId: number, iso: string) {
    setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, drafts: sortDrafts(x.drafts.map((d) => (d.id === draftId ? { ...d, date: { iso, source: 'edited' }, follows: undefined } : d))) } : x)));
  }

  const renameProject = (p: Project, name: string) => setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, name } : x)));
  /** What a draft is called; undefined, it goes by its number again. */
  const labelDraft = (p: Project, draftId: number, label: string | undefined) =>
    setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, drafts: x.drafts.map((d) => (d.id === draftId ? { ...d, label } : d)) } : x)));
  const describeProject = (p: Project, description: string) => setProjects((ps) => ps.map((x) => (x.id === p.id ? { ...x, description } : x)));

  /**
   * A draft gone from its project (`change`), deleted or moved to another (`to`). On the Table the row closes up. From the
   * chooser, a draft moved is followed to its new project, and one deleted leaves you on the Table. A project left with
   * no drafts is gone: then the project the draft went to, or the Shelf. One deleted goes out first (depart.ts).
   */
  function leaveProject(p: Project, draftId: number, change: (work: Work) => Work, to?: number) {
    // As they are when it goes, which is after its exit.
    const before: Work = { projects: latestProjects.current, runs: latestRuns.current };
    const after = change(before);
    const left = after.projects.find((x) => x.id === p.id);
    const target = to === undefined ? undefined : after.projects.find((x) => x.id === to);
    const update = () => {
      setProjects(after.projects);
      setRuns(after.runs);
      // The next draft as typed goes with the draft it is from; another keeps to its project's count.
      setWorking((w) => {
        if (!w) return w;
        const was = before.projects.find((x) => x.id === w.projectId);
        const home = w.projectId === p.id && w.baseId === draftId ? target : after.projects.find((x) => x.id === w.projectId);
        return was && home ? { ...w, projectId: home.id, name: renumbered(w.name, was, home) } : null;
      });
      // Esc doesn't go back to it.
      trail.current = trail.current.filter((t) => t.screen === 'shelf' || t.screen === 'settings' || t.projectId !== p.id || (left && (t.screen === 'table' || t.subjectId !== draftId)));
      const follow = target && (screen === 'choose' || !left);
      if (follow) setProjectId(target.id);
      else if (!left) setProjectId(null);
      if (!(follow && screen === 'choose')) {
        setSubjectId(null);
        setScreen(follow || left ? 'table' : 'shelf');
      }
      setBaseline('prev');
    };
    if (to === undefined && left && screen === 'table') closeUp(document.querySelector<HTMLElement>('.tb-row'), update);
    else zoom(update);
  }

  const draftActs = (p: Project): DraftActs => ({
    projects: projects.filter((x) => x.id !== p.id),
    only: p.drafts.length === 1,
    onMove: (draftId, to) => leaveProject(p, draftId, (w) => moveDraft(w, p.id, draftId, to), to),
    onDelete: (draftId) => {
      const go = () => leaveProject(p, draftId, (w) => deleteDraft(w, p.id, draftId));
      if (screen === 'table' && p.drafts.length > 1) go();
      else goThen(document.querySelector<HTMLElement>(screen === 'choose' ? '.choose-page.vt' : `.tb-draft[data-draft="${draftId}"]`), go);
    },
  });

  /** A project deleted from the Shelf: it goes out and the others close up. */
  function removeProject(p: Project) {
    const after = deleteProject({ projects, runs }, p.id);
    closeUp(document.querySelector<HTMLElement>('.shelf-grid'), () => {
      setProjects(after.projects);
      setRuns(after.runs);
      setWorking((w) => (w?.projectId === p.id ? null : w));
      if (projectId === p.id) {
        setProjectId(null);
        setSubjectId(null);
        setBaseline('prev');
      }
    });
  }

  /** Settings' Start Over: every project and comparison gone, and one new project holding only the first sample draft. */
  function startOver() {
    const first: ProjectDraft = { name: 'Equipment lease – draft 1', doc: sampleOriginal, layout: sampleLayout, sample: true, date: dateOf(sampleOriginal.paragraphs, undefined), id: 1, addedAt: new Date().toISOString() };
    setProjects([{ id: 1, name: projectName(first.name), drafts: [first] }]);
    setRuns([]);
    setWorking(null);
    setProjectId(1);
    setSubjectId(1);
    setScreen('table');
  }

  // ------------------------------------------------------------------ keys, and files dropped anywhere

  // Esc is Back: to the page this one was reached from. The trail is the pages in the order reached; coming to one
  // already on it cuts it back to there (so a breadcrumb, then Esc, goes up rather than round in a circle), and
  // moving about on one page (another draft, another lens) only updates where it stands.
  type Place = { screen: Screen; projectId: number | null; subjectId: number | null; baseline: number | 'prev'; lens: Lens };
  const trail = useRef<Place[]>([]);
  useEffect(() => {
    const here: Place = { screen, projectId, subjectId, baseline, lens };
    const t = trail.current;
    const same = (p: Place) => p.screen === here.screen && (here.screen === 'shelf' || here.screen === 'new' || here.screen === 'settings' || p.projectId === here.projectId);
    // Once its project is started, the New Project page is no place to go back to: the project's own page is.
    if (here.screen !== 'new' && here.screen !== 'settings' && t.some((p) => p.screen === 'new')) {
      t.splice(0, t.length, ...t.filter((p) => p.screen !== 'new'));
      if (here.screen === 'desk' || here.screen === 'choose') t.push({ ...here, screen: 'table' });
    }
    const at = t.findIndex(same);
    if (at >= 0) t.length = at;
    t.push(here);
  }, [screen, projectId, subjectId, baseline, lens]);
  const back = useRef(() => {});
  // Going back, the Table comes up on the Record if it was left there. Read as it mounts, then cleared.
  const returning = useRef(false);
  useEffect(() => void (returning.current = false), [screen]);
  back.current = () => {
    const t = trail.current;
    const to = t.at(-2);
    if (!to) return;
    t.pop();
    const p = to.projectId === null ? null : projects.find((x) => x.id === to.projectId);
    if (to.screen !== 'shelf' && to.screen !== 'new' && to.screen !== 'settings' && !p) return openShelf();
    const go = () => {
      if (p) setProjectId(p.id);
      if (to.screen === 'choose' || to.screen === 'desk') {
        setSubjectId(to.subjectId);
        setBaseline(to.baseline);
        setLens(to.lens);
        setHandoff(null);
        if (to.screen === 'desk' && to.lens === 'write' && p && to.subjectId !== null) startWriting(p, to.subjectId);
      }
      returning.current = true;
      setScreen(to.screen);
    };
    if (screen === 'settings') go();
    else zoom(go, undefined, to.screen === 'table' ? goesHome(p?.id) : undefined, p ? (to.screen === 'table' ? pagesOf(p.id) : [`d-${to.subjectId}`]) : undefined);
  };
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      // Whatever is open on the page (a menu, a card, the drafts side by side) has had the key first. In a text field
      // it steps out of the field; the next one goes back.
      const t = e.target;
      if (t instanceof HTMLElement && (t.closest('input, textarea, select') || t.isContentEditable)) {
        t.blur();
        return;
      }
      e.preventDefault();
      back.current();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const keys = useRef({ step: (_by: number) => {}, lens: (_to: Lens) => {}, choose: (_to: Lens) => {}, out: () => {} });
  keys.current = {
    choose,
    step: (by) => {
      const to = drafts[at + by];
      if (to) pickSubject(to.id);
    },
    lens: (to) => ((to !== 'compare' && to !== 'triage') || against) && switchLens(to),
    out: () => project && openTable(project.id),
  };
  useEffect(() => {
    if (screen !== 'desk' && screen !== 'choose') return;
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.closest('input, textarea, select, [role="listbox"], [role="menu"]') || t.isContentEditable)) return;
      if (screen === 'choose') {
        const to = ({ r: 'read', t: 'triage', c: 'compare', w: 'write' } as const)[e.key.toLowerCase() as 'r'];
        if (!to) return;
        e.preventDefault();
        return keys.current.choose(to);
      }
      if (e.key === '[') keys.current.step(-1);
      else if (e.key === ']') keys.current.step(1);
      else if (e.key === 'r' || e.key === 'R') keys.current.lens('read');
      else if (e.key === 'c' || e.key === 'C') keys.current.lens('compare');
      else if (e.key === 't' || e.key === 'T') keys.current.lens('triage');
      else if (e.key === 'w' || e.key === 'W') keys.current.lens('write');
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  const inProject = (screen === 'table' || screen === 'choose' || screen === 'desk') && project;
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');
  /** Files held here are for a new project: its page is what asks for them. */
  const forNew = screen === 'shelf' || screen === 'new';
  const dropProps = {
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e) || screen === 'merge' || screen === 'settings') return;
      e.preventDefault();
      setDropping(true);
      setUnasked(false);
      // Their names aren't told until they are let go, but how many they are is, and what kind, if this computer knows Word's.
      setHolding([...e.dataTransfer.items].filter((f) => f.kind === 'file' && (!f.type || f.type.endsWith('wordprocessingml.document'))).length || 1);
    },
    onDragLeave: (e: DragEvent) => {
      // Out of the window, not from one thing in it to another.
      if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
      setDropping(false);
      if (screen !== 'shelf' || !dropping) return;
      setUnasked(true);
      window.setTimeout(() => setUnasked(false), 180);
    },
    onDrop: (e: DragEvent) => {
      setDropping(false);
      // Already taken by the place it was let go over.
      if (e.defaultPrevented || !hasFiles(e) || screen === 'merge' || screen === 'settings') return;
      e.preventDefault();
      const files = [...e.dataTransfer.files];
      if (forNew) dropDrafts(files);
      else void addFiles(files, inProject || null);
    },
  };
  // A place waits for each file held over the page.
  const { places } = starting;
  const asked = forNew && (dropping || reading || unasked);
  const shownPlaces = useMemo(() => (asked ? withRoom(places, holding) : places), [asked, places, holding]);

  // ------------------------------------------------------------------ the screen

  const name = (d: ProjectDraft) => d.label ?? (project ? titleCase(shortName(d.name, project.name)) : d.name);
  const crumbs: Crumb[] = [{ label: 'Home', onClick: screen === 'shelf' ? undefined : openShelf }];
  if (screen === 'settings') crumbs.push({ label: 'Settings' });
  else if (screen === 'new') crumbs.push({ label: 'New Project' });
  else if (project && screen !== 'shelf') {
    crumbs.push({ label: titleCase(project.name) || 'New Project', onClick: screen === 'table' ? undefined : () => openTable(project.id) });
    if (screen === 'merge') crumbs.push({ label: 'Combine Markups' });
    if ((screen === 'desk' || screen === 'choose') && subject) crumbs.push({ label: screen === 'desk' && lensNow === 'write' && working ? titleCase(shortName(working.name, project.name)) : name(subject) });
  }
  const editing = lensNow === 'write' && working ? working : null;
  const rounds = (screen === 'desk' || screen === 'choose') && project ? roundsOf(project, runs) : [];
  // The chooser's drafts: each against the one before it; the one in front as the Desk has it.
  const chooserDrafts: ChooserDraft[] =
    screen === 'choose' && project
      ? drafts.map((d, i) =>
          i === at
            ? {
                draft: d,
                round: against && drafts.indexOf(against) === at - 1 ? (rounds[at - 1] ?? null) : null,
                run,
                previousName: against ? name(against) : null,
                writing: project.inProgress?.find((w) => w.baseId === d.id) ?? null,
              }
            : {
                draft: d,
                round: rounds[i - 1] ?? null,
                run: runs.find((r) => r.originalId === drafts[i - 1]?.id && r.revisedId === d.id) ?? null,
                previousName: drafts[i - 1] ? name(drafts[i - 1]!) : null,
                writing: project.inProgress?.find((w) => w.baseId === d.id) ?? null,
              },
        )
      : [];

  return (
    <div className={dropping ? 'ws dropping' : 'ws'} data-screen={screen} {...dropProps}>
      <TopBar
        crumbs={crumbs}
        onHome={openShelf}
        settingsOpen={screen === 'settings'}
        onSettings={() => {
          if (screen === 'settings') return setScreen(before);
          setBefore(screen);
          setScreen('settings');
        }}
        middle={
          // Not on the chooser: its four ways in are the same lenses (owner, 2026-12-18).
          screen === 'desk' && project && subject ? (
            <LensSwitch lens={headed ?? lensNow} onLens={switchLens} project={project} subject={subject} />
          ) : null
        }
      />

      {notice && (
        <div className="ws-notice" onClick={() => setNotice(null)}>
          <Notice kind="err" lead="That didn’t work.">
            {notice}
          </Notice>
        </div>
      )}

      {saveFailed && !failureSeen && !notice && (
        <div className="ws-notice" onClick={() => setFailureSeen(true)}>
          <Notice kind="err" lead="Your latest changes aren’t saved.">
            The browser’s storage is full or blocked. Keep this tab open: Redline keeps trying.
          </Notice>
        </div>
      )}

      {screen === 'settings' ? (
        <SettingsPage onStartOver={startOver} />
      ) : screen === 'merge' && project ? (
        <MergePage key={project.id} project={project} onBack={() => openTable(project.id)} onOpen={(baseId, paragraphs) => writeWith(project, baseId, paragraphs, null)} />
      ) : screen === 'table' && project ? (
        <Table
          key={project.id}
          project={project}
          // Zoomed out of a draft (the chooser or the Desk): its page flies home to the row, brought into view.
          from={shown.current && (shown.current.screen === 'choose' || shown.current.screen === 'desk') ? shown.current.subject : null}
          back={returning.current}
          runs={runs}
          onOpenDraft={(d) => openDraft(project, d)}
          onOpenAt={(d, at) => openAt(project, d, at)}
          onOpenPair={(a, b, block) => openPair(project, a, b, block)}
          onWrite={(baseId) => write(project, baseId)}
          onFiles={(files) => void addFiles(files, project)}
          onSample={() => addSample(project)}
          onCombine={() => setScreen('merge')}
          onRename={(n) => renameProject(project, n)}
          onDescribe={(d) => describeProject(project, d)}
          onRestore={(paragraph, text) => restoreWording(project, paragraph, text)}
          onLabel={(id, label) => labelDraft(project, id, label)}
          acts={draftActs(project)}
        />
      ) : screen === 'choose' && project && subject ? (
        <Chooser
          key={project.id}
          drafts={chooserDrafts}
          index={at}
          onPick={(i) => drafts[i] && pickOnChooser(drafts[i])}
          onChoose={choose}
          onLabel={(id, label) => labelDraft(project, id, label)}
          acts={draftActs(project)}
        />
      ) : screen === 'desk' && project && subject ? (
        <>
          <main ref={stage} className={lensNow === 'write' ? 'screen project-screen ws-stage' : 'screen project-screen ws-stage page-flies'} style={{ '--vt-subject': `d-${subject.id}` } as CSSProperties}>
            {editing ? (
              <DraftEditor
                key={`${editing.projectId}:${editing.baseId}`}
                base={subject}
                baseNumber={at + 1}
                drafts={drafts}
                projectName={project.name}
                number={drafts.length + 1}
                name={editing.name}
                initial={editing.paragraphs}
                saved={project.inProgress?.find((w) => w.baseId === editing.baseId) ?? null}
                storage={saveFailed ? 'failed' : storedProjects === projects ? 'saved' : 'saving'}
                lens={lensRef}
                handoff={handoff}
                onRename={(n) => setWorking((w) => w && { ...w, name: n })}
                onChange={(paragraphs) => setWorking((w) => w && { ...w, paragraphs })}
                onReview={(where) => {
                  setHandoff(where);
                  setLens('compare');
                }}
                onDiscard={() => {
                  swapTools('compare', (where) => {
                    setHandoff(where);
                    setProjects((ps) => dropProgress(ps, project.id, editing.baseId));
                    setWorking(null);
                    setLens('compare');
                  });
                }}
                onSave={(paragraphs) => saveProgress(project, editing, paragraphs)}
                onFinish={(paragraphs) => finishWorking(project, editing, paragraphs)}
              />
            ) : lensNow === 'triage' && against ? (
              run && (
                <TriageView
                  key={run.id}
                  run={run}
                  revised={subject}
                  numbers={{ original: drafts.indexOf(against) + 1, revised: at + 1 }}
                  lens={lensRef}
                  onMark={(blocks, mark, note) => markTriage(run.id, blocks, mark, note)}
                  onOpen={(block) => readFlagged(run.id, block)}
                  replacing={writingHere || !!project.inProgress?.some((w) => w.baseId === subject.id)}
                  onRespond={() => respond(project, run, subject.id)}
                />
              )
            ) : lensNow === 'compare' && against ? (
              run && (
                // Keyed by the comparison, so each plays its entrance (unless come to from another lens or draft).
                <ReviewPage
                  key={run.id}
                  run={run}
                  docView={docView}
                  onDocView={setView}
                  onSelect={(block) => select(run.id, block)}
                  onCompareNext={() => {
                    // Every change read: the next draft is the next step.
                    picker.current?.click();
                  }}
                  onNewDraft={() => switchLens('write')}
                  numbers={{ original: drafts.indexOf(against) + 1, revised: at + 1 }}
                  handoff={handoff}
                  lens={lensRef}
                  arriving={arriving}
                  settled={inPlace.current}
                  onComments={(edit) => editComments(project, subject.id, edit)}
                  picker={(look) => <AgainstPicker look={look} project={project} subject={subject} against={against} onAgainst={pickBaseline} />}
                />
              )
            ) : (
              <ReadView
                key={subject.id}
                draft={subject}
                number={at + 1}
                total={drafts.length}
                round={rounds[at - 1] ?? null}
                previousName={drafts[at - 1] ? name(drafts[at - 1]!) : null}
                lens={lensRef}
                handoff={handoff}
                writing={!!project.inProgress?.some((w) => w.baseId === subject.id)}
                onCompare={() => switchLens('compare')}
                onWrite={() => switchLens('write')}
                onSetDate={(iso) => setDraftDate(project, subject.id, iso)}
                onSetDraft={(info) => setDraftInfo(project, subject.id, info)}
                onComments={(edit) => editComments(project, subject.id, edit)}
              />
            )}
          </main>
        </>
      ) : null}

      {/* Home stays a moment under the New Project page as it closes over it. */}
      {(screen === 'shelf' || (screen === 'new' && under)) && (
        <Shelf
          projects={projects}
          runs={runs}
          onOpen={openTable}
          onRename={renameProject}
          onDelete={removeProject}
          onNew={() => zoom(() => setScreen('new'))}
          onSamples={loadSamples}
        />
      )}

      {/* One instance from files held over Home to the page they fill. */}
      {(screen === 'new' || (screen === 'shelf' && (dropping || unasked))) && (
        <NewProject
          places={shownPlaces}
          held={dropping || unasked}
          overHome={screen === 'shelf'}
          leaving={unasked}
          firstId={nextId(projects.flatMap((p) => p.drafts))}
          onFiles={addPlaces}
          onClear={clearPlace}
          onRemove={removePlace}
          onSwap={swapPlaces}
          onMove={carryPlace}
          onStart={startProject}
        />
      )}

      {/* The file chooser behind "Add a Word File" and Compare's "Add next draft". */}
      <input
        ref={picker}
        type="file"
        className="sr-only"
        multiple
        tabIndex={-1}
        aria-hidden="true"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => {
          if (e.target.files?.length) void addFiles([...e.target.files], inProject || null);
          e.target.value = '';
        }}
      />

      {/* On a project's own pages. Home and New Project have the New Project page ask. */}
      {dropping && !forNew && (
        <div className="ws-drop" aria-hidden="true">
          <span>
            <Upload size={28} strokeWidth={1.4} />
            <b>{`Drop to add to ${(inProject && titleCase(inProject.name)) || 'this project'}`}</b>
            <span>Each draft takes its place by date and is compared with the one before it.</span>
          </span>
        </div>
      )}
    </div>
  );
}
