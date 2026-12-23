import { describe, expect, it } from 'vitest';
import { deleteDraft, deleteProject, moveDraft, type Work } from '../src/drafts.ts';
import type { DraftInProgress, Project, ProjectDraft, Run } from '../src/model.ts';

const draft = (id: number, iso: string) => ({ id, name: `Draft file ${id}`, date: { iso, source: 'file' }, addedAt: iso }) as ProjectDraft;
const writing = (baseId: number, name: string): DraftInProgress => ({ baseId, name, paragraphs: [], savedAt: '2026-01-01T00:00:00Z' });
const run = (id: number, projectId: number, originalId: number, revisedId: number) => ({ id, projectId, originalId, revisedId, seen: [1, 2] }) as unknown as Run;

const lease: Project = {
  id: 1,
  name: 'Barn Lease',
  drafts: [draft(1, '2026-01-01'), draft(2, '2026-02-01'), draft(3, '2026-03-01')],
  inProgress: [writing(2, 'My own name'), writing(3, 'Barn Lease – Draft 4')],
};
const sale: Project = { id: 2, name: 'Tractor Sale', drafts: [draft(4, '2026-01-15'), draft(5, '2026-02-15')], inProgress: [writing(5, 'Tractor Sale – Draft 3')] };
const work: Work = { projects: [lease, sale], runs: [run(1, 1, 1, 2), run(2, 1, 2, 3), run(3, 1, 1, 3), run(4, 2, 4, 5)] };

const ids = (w: Work, projectId: number) => w.projects.find((p) => p.id === projectId)?.drafts.map((d) => d.id);

describe('deleting a draft', () => {
  it('takes its comparisons and the draft being written from it, and nothing else', () => {
    const after = deleteDraft(work, 1, 2);
    expect(ids(after, 1)).toEqual([1, 3]);
    expect(after.runs.map((r) => r.id)).toEqual([3, 4]);
    // The one left keeps up with the count.
    expect(after.projects[0]!.inProgress!.map((w) => w.name)).toEqual(['Barn Lease – Draft 3']);
    expect(after.projects[1]).toBe(sale);
  });

  it('takes the project with its only draft', () => {
    const after = deleteDraft(deleteDraft(work, 2, 4), 2, 5);
    expect(after.projects).toEqual([lease]);
    expect(after.runs.map((r) => r.id)).toEqual([1, 2, 3]);
  });
});

describe('deleting a project', () => {
  it('takes its drafts and their comparisons, and nothing else', () => {
    const after = deleteProject(work, 1);
    expect(after.projects).toEqual([sale]);
    expect(after.runs.map((r) => r.id)).toEqual([4]);
  });

  it('takes a comparison with a draft since moved to another project', () => {
    const after = deleteProject(moveDraft(work, 1, 3, 2), 1);
    expect(ids(after, 2)).toEqual([4, 5, 3]);
    expect(after.runs.map((r) => r.id)).toEqual([4]);
  });

  it('does nothing for a project that is not there', () => {
    expect(deleteProject(work, 77)).toEqual(work);
  });
});

describe('moving a draft', () => {
  it('puts it in its place by date, with the draft being written from it', () => {
    const after = moveDraft(work, 1, 3, 2);
    expect(ids(after, 1)).toEqual([1, 2]);
    expect(ids(after, 2)).toEqual([4, 5, 3]);
    expect(after.projects[0]!.inProgress!.map((w) => w.name)).toEqual(['My own name']);
    expect(after.projects[1]!.inProgress).toMatchObject([
      { baseId: 5, name: 'Tractor Sale – Draft 4' },
      { baseId: 3, name: 'Tractor Sale – Draft 4' },
    ]);
  });

  it('comes back as it was', () => {
    const back = moveDraft(moveDraft(work, 1, 2, 2), 2, 2, 1);
    expect(ids(back, 1)).toEqual([1, 2, 3]);
    expect(ids(back, 2)).toEqual([4, 5]);
    expect(back.runs).toEqual(work.runs);
  });

  it('takes a comparison to the project that has both its drafts', () => {
    const one = moveDraft(work, 1, 1, 2);
    expect(one.runs.find((r) => r.id === 1)!.projectId).toBe(1);
    expect(moveDraft(one, 1, 2, 2).runs.find((r) => r.id === 1)!.projectId).toBe(2);
  });

  it('leaves no empty project behind', () => {
    const single: Work = { projects: [{ id: 1, name: 'Wrong', drafts: [draft(9, '2026-01-20')] }, sale], runs: [] };
    const after = moveDraft(single, 1, 9, 2);
    expect(after.projects.map((p) => p.id)).toEqual([2]);
    expect(ids(after, 2)).toEqual([4, 9, 5]);
  });

  it('does nothing without somewhere to go', () => {
    expect(moveDraft(work, 1, 2, 1)).toEqual(work);
    expect(moveDraft(work, 1, 2, 77)).toEqual(work);
  });
});
