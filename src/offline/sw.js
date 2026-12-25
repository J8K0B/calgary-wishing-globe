// Keeps the globe on this device, so that it opens without a network once it has been here. The build fills in the list
// (vite.config.js). Only what the build made and the bare page are kept: ballots, names and share links never pass through here.
const FILES = [/* files */],
  VERSION = 'version';
const HERE = self.registration.scope,
  SHELF = `dome-${VERSION}`,
  PAGE = 'dome-page';
const url = (f) => new URL(f, HERE).href;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(SHELF).then((shelf) =>
      Promise.all([
        // the browser still has most of them from the first visit
        ...FILES.map(async (f) => {
          const old = await caches.match(url(f));
          return old ? shelf.put(url(f), old) : shelf.add(url(f));
        }),
        fetch(HERE).then((r) => (r.ok ? caches.open(PAGE).then((c) => c.put(HERE, r)) : null)),
      ]),
    ),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((all) => Promise.all(all.filter((k) => k.startsWith('dome-') && k !== SHELF && k !== PAGE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** The page itself: always the fresh one while there is a network, for it carries the changeover and the helpline. */
async function page(request) {
  try {
    const slow = AbortSignal.timeout(6000),
      r = await fetch(request, { signal: slow });
    // a share link's page names its owner: not kept
    if (r.ok && !new URL(request.url).search) {
      const copy = r.clone();
      caches
        .open(PAGE)
        .then((c) => c.put(HERE, copy))
        .catch(() => {});
    }
    if (r.ok || r.status < 500) return r;
    return (await caches.match(HERE)) ?? r;
  } catch {
    return (await caches.match(HERE)) ?? Response.error();
  }
}

/** Files with a hash in their name never change: from the shelf, or once from the network. */
async function asset(request) {
  const hit = await caches.match(request.url);
  if (hit) return hit;
  const r = await fetch(request);
  if (r.ok && r.status === 200) {
    const copy = r.clone();
    caches
      .open(SHELF)
      .then((c) => c.put(request.url, copy))
      .catch(() => {});
  }
  return r;
}

self.addEventListener('fetch', (e) => {
  const { request } = e,
    u = new URL(request.url);
  if (request.method !== 'GET' || !u.href.startsWith(HERE)) return;
  const path = u.href.slice(HERE.length).split(/[?#]/)[0];
  if (request.mode === 'navigate') {
    if (path === '' || path === 'index.html') e.respondWith(page(request));
  } else if (path.startsWith('assets/')) e.respondWith(asset(request));
});
