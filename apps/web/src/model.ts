// What the screens share: a chosen draft; a project (one deal's drafts, in date order); and a comparison of two of
// its drafts with its review progress and notes. Projects and comparisons are kept in this browser (store.ts).
import type { DocumentText, Paragraph, Redline } from '@redline/diff-core';
import type { ActivityNote } from './components/Activity.tsx';
import type { DocLayout } from './components/Pages.tsx';

/** Where a draft's date came from: its own text, Word's "last saved" date, the file's date, the reviewer, or the day
 * it was written in Redline's editor. */
export type DateSource = 'document' | 'saved' | 'file' | 'edited' | 'written';

export interface DraftDate {
  /** `YYYY-MM-DD`: a calendar date, with no time or time zone. */
  iso: string;
  source: DateSource;
  /** For a date read from the document: the words it was read from. */
  text?: string;
}

export interface Draft {
  name: string;
  doc: DocumentText;
  layout: DocLayout;
  date: DraftDate;
  /** One of the invented sample drafts, labelled as such on the review screen. */
  sample?: boolean;
}

/** Which side of the deal sent a draft: the reviewer's side, or the other party. */
export type DraftSide = 'ours' | 'theirs';

/** A draft in a project. */
export interface ProjectDraft extends Draft {
  id: number;
  /** What the reviewer calls it, typed over "Draft 2" on the chooser; none while it goes by its number. */
  label?: string;
  /** When it was added, to order drafts that share a date. */
  addedAt: string;
  /** The draft it comes after, where the reviewer said so (starting the project, draftOrder.ts) and the dates say
   * otherwise. A date set by hand takes over from it. */
  follows?: number;
  /** Who sent it, once the reviewer has said: for whose wording each clause is (ProjectDetails' Who Wrote What). */
  side?: DraftSide;
  /** A point the deal reached with this draft, shown on the timeline ("Sent to counterparty", "Execution version"). */
  milestone?: string;
}

/** Milestones offered when naming one; any other words will do. */
export const MILESTONES = ['Sent to counterparty', 'Received from counterparty', 'Agreed in principle', 'Final for signature', 'Execution version', 'Signed'];

/** A draft's side as a word: "Us" or "Them". */
export const sideLabel = (side: DraftSide | undefined) => (side === 'ours' ? 'Us' : side === 'theirs' ? 'Them' : null);

/**
 * The next draft, written in Redline's editor and saved but not finished: changes to one of the project's drafts.
 * It stands in for the New Draft on the timeline until it is finished (then it is a draft like the others) or
 * discarded. At most one per draft it was started from.
 */
export interface DraftInProgress {
  /** The draft it was started from, and is compared with. */
  baseId: number;
  name: string;
  paragraphs: Paragraph[];
  /** When it was last saved (ISO). */
  savedAt: string;
}

/** One deal or document over time: its drafts, kept in date order. */
export interface Project {
  id: number;
  name: string;
  /** A line or two about the project, written on its Home tab. */
  description?: string;
  drafts: ProjectDraft[];
  /** Drafts being written here, saved but not finished; most recently saved last. */
  inProgress?: DraftInProgress[];
}

export const isProjectDraft = (d: Draft): d is ProjectDraft => 'id' in d;

/** Drafts in date order; drafts with the same date in the order they were added; one said to follow another, after it. */
export function sortDrafts(drafts: ProjectDraft[]): ProjectDraft[] {
  const sorted = [...drafts].sort((a, b) => a.date.iso.localeCompare(b.date.iso) || a.addedAt.localeCompare(b.addedAt));
  // One moved can leave behind one that follows it: again until all are in place (at most once for each).
  for (let pass = 0, moved = true; moved && pass < drafts.length; pass++) {
    moved = false;
    for (const d of drafts) {
      if (d.follows === undefined) continue;
      const after = sorted.findIndex((x) => x.id === d.follows);
      const at = sorted.indexOf(d);
      if (after <= at) continue;
      // Taken out from before it, the other has moved up one: this puts it straight after.
      sorted.splice(after, 0, ...sorted.splice(at, 1));
      moved = true;
    }
  }
  return sorted;
}

/** A project's name from a draft's: without the draft or version marker ("Lease – draft 2", "Lease v3"). */
export function projectName(draftName: string): string {
  const name = draftName
    .replace(/(?:\s*\(\d+\)|[\s_–—-]+(?:(?:draft|version|ver|rev|revision|v)\.?\s*\d+[a-z]?|final|clean|redline))\s*$/i, '')
    .trim();
  return name || draftName;
}

export type Slot = 'original' | 'revised';
/** Stack: the revised draft in front, marked up, the original behind it, beside the list of changes. Side: both drafts
 * side by side, the list closed. */
export type DocView = 'stack' | 'side';

/** A comparison run in this tab, with who ran it, how far the review got and the notes saved under it. */
export interface Run {
  id: number;
  projectId: number;
  originalId: number;
  revisedId: number;
  author: string;
  redline: Redline;
  original: Draft;
  revised: Draft;
  comparedAt: Date;
  notes: ActivityNote[];
  /** Blocks (changes) the reviewer has opened. */
  seen: number[];
  /** The change on screen, or null before the first. */
  at: number | null;
  /** Changes sorted in Triage: passed as fine, or flagged to read properly, with a note. Kept apart from `seen`: a
   * change passed at a swipe has been sorted, not reviewed. */
  triage?: TriageMark[];
}

/** A change as sorted in Triage. */
export interface TriageMark {
  block: number;
  mark: 'fine' | 'flag';
  note?: string;
}

export function changeCount(redline: Redline): number {
  const s = redline.stats;
  return s.paragraphsModified + s.paragraphsInserted + s.paragraphsDeleted;
}

/** Changes not yet opened. */
export function unreviewed(run: Run): number {
  return Math.max(0, changeCount(run.redline) - run.seen.length);
}

/** A project's changes not yet opened, in the comparisons on its timeline (each draft with the one before it). */
export function projectUnreviewed(project: Project, runs: Run[]): number {
  const onLine = new Set(project.drafts.slice(1).map((d, i) => `${project.drafts[i]!.id}:${d.id}`));
  return runs.filter((r) => r.projectId === project.id && onLine.has(`${r.originalId}:${r.revisedId}`)).reduce((n, r) => n + unreviewed(r), 0);
}

const DAY_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** "15 Mar 2026". */
export const formatDay = (iso: string) => DAY_FORMAT.format(new Date(`${iso}T00:00:00Z`));

/** Days since 1970, for placing dates along a line. */
export const dayNumber = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;

const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });
const SHORT_DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });

/** When something was saved, briefly: "3:42 pm" today, else "12 Dec". */
export function formatSaved(iso: string): string {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? TIME_FORMAT.format(d) : SHORT_DAY.format(d);
}
