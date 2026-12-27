// Files whose names are content hashes come from the cache, and so do the textures of the kit, which are renewed for the next
// visit. Pages come from the network, and without a network there is a notice. Everything else passes untouched: the game
// lives on the server, and case data must never be stored here.

const FILES = 'files-1';
const HASHED = ['/_next/static/', '/cases/', '/audio/', '/voices/', '/brand/', '/fonts/'];
const TEXTURES = '/ui/';
/** More than the game has. Beyond that the oldest go first: files of releases long gone. */
const MAX_FILES = 3000;

const OFFLINE_PAGE = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>连不上</title>
<style>
  body { display: grid; place-content: center; justify-items: center; height: 100dvh; margin: 0; padding: 24px;
    box-sizing: border-box; background: #0c0a09; color: #dfc48f; font: 17px/1.8 'Songti SC', STSong, serif; text-align: center; }
  h1 { margin: 0; font-size: 28px; letter-spacing: .1em; }
  p { text-wrap: balance; }
  button { min-width: 160px; min-height: 48px; margin-top: 16px; border: 1px solid #6b4f25; background: none; color: inherit; font: inherit; }
</style>
<h1>连不上服务器</h1>
<p>请检查网络。进度都存在服务器上，连上就能接着查。</p>
<button onclick="location.reload()">再试一次</button>
<script>addEventListener('online', () => location.reload())</script>
</html>`;

// No waiting for old pages to close: nothing here depends on the release a page belongs to.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const outdated = (await caches.keys()).filter(name => name !== FILES);
    await Promise.all(outdated.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin || pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => new Response(OFFLINE_PAGE, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
    event.waitUntil(dropOldest());
  } else if (HASHED.some(folder => pathname.startsWith(folder))) {
    event.respondWith(cacheFirst(event));
  } else if (pathname.startsWith(TEXTURES)) {
    event.respondWith(cacheAndRenew(event));
  }
});

async function cacheFirst(event) {
  const cache = await caches.open(FILES);
  const known = await cache.match(event.request);
  if (known) return known;
  const response = await fetch(event.request);
  // Only what the server itself calls immutable: a development server uses the same file names again and again.
  if (response.ok && /immutable/.test(response.headers.get('Cache-Control'))) {
    event.waitUntil(cache.put(event.request, response.clone()).catch(() => undefined)); // storage full: works without
  }
  return response;
}

/** What `stale-while-revalidate` in next.config.ts asks for, also in browsers that do not keep to it. */
async function cacheAndRenew(event) {
  const cache = await caches.open(FILES);
  const known = await cache.match(event.request);
  // What the browser has kept from before this worker came is good enough as well.
  const renewal = fetch(event.request, known && { cache: 'no-cache', priority: 'low' });
  event.waitUntil(renewal.then(response => response.ok && cache.put(event.request, response.clone())).catch(() => undefined));
  return known ?? renewal;
}

async function dropOldest() {
  const cache = await caches.open(FILES);
  const files = await cache.keys();
  await Promise.all(files.slice(0, -MAX_FILES).map(file => cache.delete(file)));
}
