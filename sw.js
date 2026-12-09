// 오프라인에서도 열리도록 앱 파일을 저장해 둡니다. 앱을 고치면 VERSION 숫자를 올려 주세요.
const VERSION = 'jagup-v7';
const SHELL = ['./', './index.html', './styles.css?v=4', './app.js', './docs.js', './util.js', './sync.js', './firebase-config.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const scope = self.registration.scope;
const paths = new Set(SHELL.map(p => new URL(p, scope).pathname));
function key(url) {
  const u = new URL(url, scope);
  if (u.href.split('?')[0] === scope) return new URL('index.html', scope).href;
  u.search = '';
  return u.href;
}
async function latest(cache, url) {
  const target = new URL(key(url));
  target.searchParams.set('release', VERSION);
  const response = await fetch(target, { cache: 'no-store' });
  if (!response.ok) throw Error('Unavailable: ' + target.pathname);
  await cache.put(key(url), response.clone()).catch(() => {});
  return response;
}
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(VERSION);
  await Promise.all([...new Set(SHELL.map(key))].map(url => latest(cache, url)));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  for (const name of await caches.keys()) {
    if (/^jagup-v[0-9]+$/.test(name) && name !== VERSION) await caches.delete(name);
  }
})()));
self.addEventListener('fetch', event => {
  const req = event.request, u = new URL(req.url);
  if (req.method !== 'GET') return;
  if (u.origin === location.origin && paths.has(u.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const saved = await cache.match(key(u.href));
      const network = latest(cache, u.href);
      if (!saved) return network;
      return Promise.race([network.catch(() => saved), new Promise(resolve => setTimeout(() => resolve(saved), 3500))]);
    })());
    return;
  }
  if (u.origin === location.origin || ['fonts.googleapis.com','fonts.gstatic.com','www.gstatic.com'].includes(u.hostname)) {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') await cache.put(req,res.clone()).catch(() => {});
      return res;
    })());
  }
});
