// Projects and their comparisons, kept in this browser (IndexedDB) so a project's history survives closing the tab.
// Nothing leaves the computer. The drafts are kept as read (their text and page layout), not as the .docx files.
// Everything is one record, written a moment after each change; dates are stored as ISO strings.

import type { Project, Run } from './model.ts';

const DB = 'redline';
const STORE = 'state';
const KEY = 'v1';

export interface Saved {
  projects: Project[];
  runs: Run[];
}

type StoredRun = Omit<Run, 'comparedAt' | 'notes'> & { comparedAt: string; notes: { text: string; at: string }[] };

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** What was saved, or an empty start if nothing was (or the browser keeps no storage here). */
export async function load(): Promise<Saved> {
  try {
    const db = await open();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    const v = raw as { projects?: Project[]; runs?: StoredRun[] } | undefined;
    return {
      projects: v?.projects ?? [],
      runs: (v?.runs ?? []).map((r) => ({
        ...r,
        comparedAt: new Date(r.comparedAt),
        notes: r.notes.map((n) => ({ text: n.text, at: new Date(n.at) })),
      })),
    };
  } catch {
    return { projects: [], runs: [] };
  }
}

/** Writes everything, and says whether it was kept: false when the browser has no storage here, or no room left. */
export async function save(state: Saved): Promise<boolean> {
  const value = {
    projects: state.projects,
    runs: state.runs.map((r) => ({ ...r, comparedAt: r.comparedAt.toISOString(), notes: r.notes.map((n) => ({ text: n.text, at: n.at.toISOString() })) })),
  };
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      // Out of room, the browser can call the write off as it finishes, with no error event before.
      tx.onabort = () => reject(tx.error);
    }).finally(() => db.close());
    return true;
  } catch {
    // Private windows, blocked or full storage: the work stays on screen, and the app says it isn't kept.
    return false;
  }
}
