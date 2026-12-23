import { describe, expect, it } from 'vitest';
import { serviceWorker } from '../offline.ts';

const page = '<script src="/assets/index-a.js"></script>';
const files = ['index.html', 'assets/index-a.js', 'assets/index-a.css', 'assets/serif.woff2', 'assets/serif.woff'];
const cacheOf = (sw: string) => /CACHE = '(.+?)'/.exec(sw)![1];

describe('serviceWorker', () => {
  it('is a script that keeps the built files, without the older fonts', () => {
    const sw = serviceWorker(page, files);
    expect(() => new Function(sw)).not.toThrow();
    expect(sw).toContain('const ASSETS = ["/assets/index-a.css","/assets/index-a.js","/assets/serif.woff2"]');
    expect(sw).toContain('const SCRIPTS = ["/assets/index-a.js"]');
  });

  it('keeps each build under a name of its own', () => {
    const one = cacheOf(serviceWorker(page, files));
    expect(cacheOf(serviceWorker(page, files))).toBe(one);
    expect(cacheOf(serviceWorker(page, [...files, 'assets/more.js']))).not.toBe(one);
    expect(cacheOf(serviceWorker(page.replace('</', ' </'), files))).not.toBe(one);
  });
});
