import { afterEach, describe, expect, it, vi } from 'vitest';
import { save } from '../src/store.ts';

/** A stand-in for the browser's storage whose one write ends as told. */
function storage(end: 'complete' | 'error' | 'abort') {
  const close = vi.fn();
  const tx: Record<string, unknown> = { error: new Error('no room'), objectStore: () => ({ put: () => queueMicrotask(() => (tx[`on${end}`] as () => void)()) }) };
  const req: Record<string, unknown> = { result: { transaction: () => tx, close } };
  vi.stubGlobal('indexedDB', { open: () => (queueMicrotask(() => (req.onsuccess as () => void)()), req) });
  return close;
}
afterEach(() => vi.unstubAllGlobals());

describe('saving', () => {
  const state = { projects: [], runs: [] };

  it('says it was kept once the write has finished', async () => {
    const close = storage('complete');
    expect(await save(state)).toBe(true);
    expect(close).toHaveBeenCalled();
  });

  it.each(['error', 'abort'] as const)('says it was not kept when the write ends in %s', async (end) => {
    const close = storage(end);
    expect(await save(state)).toBe(false);
    expect(close).toHaveBeenCalled();
  });

  it('says it was not kept when the browser has no storage here', async () => {
    vi.stubGlobal('indexedDB', { open: () => { throw new Error('blocked'); } });
    expect(await save(state)).toBe(false);
  });
});
