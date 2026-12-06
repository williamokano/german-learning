/* Deutsch lernen — service worker. Generated at build time by
   src/integrations/service-worker.mjs, which fills in VERSION, BASE and PRECACHE.

   Caches
   - shell-<version>  precached at install: app code (/_astro/*), key pages and the
                      whole Einbürgerungstest (page + images). Replaced on each deploy.
   - pages-<version>  every page you open, network-first (fresh when online, cached
                      when offline or the network is very slow). On a deploy, pages from the old cache are
                      re-fetched in the background so they keep working offline.
   - audio            MP3s you've played once; served with Range support (Safari).
   A new version activates only once no tab runs the old one (no skipWaiting), so a
   page never loses the scripts it was built with. */

const VERSION = __VERSION__;
const BASE = __BASE__;
const PRECACHE = __PRECACHE__;
const SHELL = `shell-${VERSION}`;
const PAGES = `pages-${VERSION}`;
const AUDIO = 'audio';
/** Servers add Vary (Origin, Accept-Encoding) that doesn't change the bytes; module
    scripts send Origin and the precache requests didn't, so Vary must be ignored. */
const MATCH = { ignoreSearch: true, ignoreVary: true };

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const oldPages = names.filter(n => n.startsWith('pages-') && n !== PAGES);
      // Refresh previously visited pages into the new cache (best effort, in the background).
      for (const name of oldPages) {
        const old = await caches.open(name);
        const reqs = await old.keys();
        const fresh = await caches.open(PAGES);
        Promise.allSettled(reqs.map(r => fetch(r.url).then(res => res.ok && fresh.put(r.url, res))))
          .then(() => caches.delete(name));
      }
      await Promise.all(names.filter(n => n.startsWith('shell-') && n !== SHELL).map(n => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', event => {
  if (event.data === 'version') event.source?.postMessage({ type: 'version', version: VERSION });
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(`${BASE}/`)) return;

  if (req.mode === 'navigate') event.respondWith(page(req));
  else if (url.pathname.startsWith(`${BASE}/audio/`)) event.respondWith(audio(req));
  else event.respondWith(asset(req));
});

/**
 * Pages: network first so content stays fresh; the cached copy when offline, or when
 * the network takes longer than NETWORK_WAIT (a weak train connection).
 */
const NETWORK_WAIT = 3500;
async function page(req) {
  const cache = await caches.open(PAGES);
  const cached = (await caches.match(req, MATCH)) ?? (await caches.match(withSlash(req.url), MATCH));
  const network = fetch(req).then(res => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  if (!cached) return network.catch(() => offlinePage());
  const slow = new Promise(resolve => setTimeout(() => resolve(cached), NETWORK_WAIT));
  return Promise.race([network.catch(() => cached), slow]);
}

/** Code, images, data: cache first (hashed or rarely changing), filled on first use. */
async function asset(req) {
  const hit = await caches.match(req, MATCH);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') (await caches.open(SHELL)).put(req, res.clone());
  return res;
}

/**
 * Audio: <audio> asks for byte ranges. Serve cached files as 206 slices; on a miss
 * pass the request through and store the full file in the background.
 */
async function audio(req) {
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(req.url, MATCH);
  if (hit) return ranged(req, hit);
  const res = await fetch(req);
  fetch(req.url)
    .then(full => full.ok && full.status === 200 && cache.put(req.url, full))
    .catch(() => {});
  return res;
}

async function ranged(req, res) {
  const range = req.headers.get('range');
  if (!range) return res;
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const size = buf.byteLength;
  let start = m && m[1] ? Number(m[1]) : 0;
  let end = m && m[2] ? Number(m[2]) : size - 1;
  if (m && !m[1] && m[2]) { start = size - Number(m[2]); end = size - 1; }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  end = Math.min(end, size - 1);
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('Content-Type') ?? 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

function withSlash(u) {
  const url = new URL(u);
  if (!url.pathname.endsWith('/') && !url.pathname.split('/').pop().includes('.')) url.pathname += '/';
  url.search = '';
  return url.href;
}

function offlinePage() {
  const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Offline · Deutsch lernen</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 16px;color:#1f2937;background:#fff}
@media (prefers-color-scheme:dark){body{background:#0f172a;color:#e5e7eb}}a{color:#3562f6}</style></head><body>
<h1>Du bist offline</h1><p>Diese Seite hast du noch nicht geöffnet, deshalb ist sie nicht gespeichert.
Offline verfügbar sind der <a href="${BASE}/einbuergerungstest/">Einbürgerungstest</a>, <a href="${BASE}/today/">Heute</a> und alle Seiten, die du schon besucht hast.</p></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
