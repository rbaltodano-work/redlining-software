// Lets the installed app open with nothing serving it: the build writes a service worker (/sw.js) that keeps the page
// and the files it needs in the browser. Only the app's own files are kept there, never a draft (those are in store.ts).
//
// A page always comes from the server when it answers, so a new build shows at the next reload, as without this; the
// copy is only for when it doesn't. Every build has its own list, so the browser sees a changed worker and takes the
// new files, all of them or none.
import type { Plugin } from 'vite';

/** Files from public/, which keep their names from build to build. */
const PUBLIC = ['/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

/** A short name for a build, from its page and files. */
function stamp(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** The worker's code, for a page (`html`) and the names of the files built for it. */
export function serviceWorker(html: string, built: string[]): string {
  // Every browser that installs apps reads .woff2, so the older fonts stay out.
  const assets = built.filter((f) => !/\.(woff|map|html)$/.test(f)).map((f) => `/${f}`).sort();
  // The page must be the one these files are for: the scripts it names.
  const scripts = assets.filter((f) => f.endsWith('.js') && html.includes(f));
  return `const CACHE = 'redline-${stamp(html + assets.join())}';
const ASSETS = ${JSON.stringify(assets)};
const PUBLIC = ${JSON.stringify(PUBLIC)};
const SCRIPTS = ${JSON.stringify(scripts)};

// A file that is gone is answered with the page itself, so what comes back is checked before it is kept.
async function keep(cache, path) {
  const res = await fetch(path, { cache: 'reload' });
  const page = (res.headers.get('content-type') || '').includes('text/html');
  if (!res.ok || page !== (path === '/')) throw new Error('Not kept: ' + path);
  if (page) {
    const html = await res.clone().text();
    if (!SCRIPTS.every((s) => html.includes(s))) throw new Error('Another build is being served');
  }
  await cache.put(path, res);
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      await Promise.all(['/', ...ASSETS, ...PUBLIC].map((path) => keep(cache, path)));
    } catch (err) {
      await caches.delete(CACHE);
      throw err;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('redline-') && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});

const kept = async (path) => (await caches.open(CACHE)).match(path);

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(async () => (await kept('/')) || Response.error()));
  } else if (ASSETS.includes(url.pathname)) {
    // Named for what is in it, so the copy is never out of date.
    e.respondWith(kept(url.pathname).then((res) => res || fetch(e.request)));
  } else if (PUBLIC.includes(url.pathname)) {
    e.respondWith(fetch(e.request).catch(async () => (await kept(url.pathname)) || Response.error()));
  }
});
`;
}

export function offline(): Plugin {
  return {
    name: 'redline-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html'];
        if (page?.type !== 'asset') this.error('No index.html to keep for offline use');
        const html = typeof page.source === 'string' ? page.source : new TextDecoder().decode(page.source);
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: serviceWorker(html, Object.keys(bundle)) });
      },
    },
  };
}
