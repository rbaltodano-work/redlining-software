// What the screens share: a chosen draft; a project (one deal's drafts, in date order); and a comparison of two of
// its drafts with its review progress and notes. Projects and comparisons are kept in this browser (store.ts).
import type { DocumentText, Redline } from '@redline/diff-core';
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

/** A draft in a project. */
export interface ProjectDraft extends Draft {
  id: number;
  /** When it was added, to order drafts that share a date. */
  addedAt: string;
}

/** One deal or document over time: its drafts, kept in date order. */
export interface Project {
  id: number;
  name: string;
  /** A line or two about the project, written on its Home tab. */
  description?: string;
  drafts: ProjectDraft[];
}

export const isProjectDraft = (d: Draft): d is ProjectDraft => 'id' in d;

/** Drafts in date order; drafts with the same date in the order they were added. */
export function sortDrafts(drafts: ProjectDraft[]): ProjectDraft[] {
  return [...drafts].sort((a, b) => a.date.iso.localeCompare(b.date.iso) || a.addedAt.localeCompare(b.addedAt));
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
