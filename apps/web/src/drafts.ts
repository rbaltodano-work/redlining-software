// A draft leaving its project: deleted, or moved to another one. What goes with it: the next draft being written from
// it, and the comparisons it is in. And a whole project deleted.
import { titleCase } from './components/ui.tsx';
import { sortDrafts, type DraftInProgress, type Project, type ProjectDraft, type Run } from './model.ts';

export interface Work {
  projects: Project[];
  runs: Run[];
}

/** The name the next draft of a project is given until it is typed over. */
const nextName = (p: Project) => `${titleCase(p.name)} – Draft ${p.drafts.length + 1}`;

/** A draft being written that still has the name it was given ("… – Draft 3") keeps to its project's count. */
export const renumbered = (name: string, was: Project, now: Project) => (name === nextName(was) ? nextName(now) : name);

function withDrafts(p: Project, drafts: ProjectDraft[], writing = p.inProgress): Project {
  const now = { ...p, drafts };
  return writing ? { ...now, inProgress: writing.map((w) => ({ ...w, name: renumbered(w.name, p, now) })) } : now;
}

/** The project without the draft, or null if that was its only one: a project is its drafts. */
function without(p: Project, draftId: number): Project | null {
  const left = p.drafts.filter((d) => d.id !== draftId);
  return left.length ? withDrafts(p, left, p.inProgress?.filter((w) => w.baseId !== draftId)) : null;
}

/** Deletes a draft, with the draft being written from it and every comparison it is in. */
export function deleteDraft({ projects, runs }: Work, projectId: number, draftId: number): Work {
  return {
    projects: projects.flatMap((p) => (p.id === projectId ? (without(p, draftId) ?? []) : p)),
    runs: runs.filter((r) => r.originalId !== draftId && r.revisedId !== draftId),
  };
}

/** Deletes a project: its drafts, what is being written in it, and every comparison one of its drafts is in. */
export function deleteProject({ projects, runs }: Work, projectId: number): Work {
  const gone = new Set(projects.find((p) => p.id === projectId)?.drafts.map((d) => d.id));
  return {
    projects: projects.filter((p) => p.id !== projectId),
    runs: runs.filter((r) => !gone.has(r.originalId) && !gone.has(r.revisedId)),
  };
}

/**
 * Moves a draft to another project, where it takes its place by date. The draft being written from it goes too. Its
 * comparisons are kept, so moving it back (or moving the draft it was compared with after it) finds how far they were
 * read; they belong to whichever project has both drafts.
 */
export function moveDraft({ projects, runs }: Work, fromId: number, draftId: number, toId: number): Work {
  const from = projects.find((p) => p.id === fromId);
  const to = projects.find((p) => p.id === toId);
  const draft = from?.drafts.find((d) => d.id === draftId);
  if (!from || !to || !draft || from === to) return { projects, runs };
  const joined = withDrafts(to, sortDrafts([...to.drafts, draft]));
  const along = (from.inProgress ?? []).filter((w) => w.baseId === draftId).map((w): DraftInProgress => ({ ...w, name: renumbered(w.name, from, joined) }));
  const moved: Project = along.length ? { ...joined, inProgress: [...(joined.inProgress ?? []), ...along] } : joined;
  const here = new Set(moved.drafts.map((d) => d.id));
  return {
    projects: projects.flatMap((p) => (p === from ? (without(p, draftId) ?? []) : p === to ? moved : p)),
    runs: runs.map((r) => (here.has(r.originalId) && here.has(r.revisedId) && r.projectId !== toId ? { ...r, projectId: toId } : r)),
  };
}
