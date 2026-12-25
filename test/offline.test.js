// The worker that keeps the globe for visits without a network, run here with a pretend browser around it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const HERE = 'https://globe.example/';
const source = readFileSync(new URL('../src/offline/sw.js', import.meta.url), 'utf8')
  .replace('[/* files */]', '["assets/index-aaaaaaaa.js","assets/world-bbbbbbbb.js"]')
  .replace("'version'", '"v1"');

function world() {
  const shelves = new Map(),
    asked = [],
    handlers = {},
    net = { up: true, status: 200 };
  const key = (r) => (typeof r === 'string' ? r : r.url);
  const open = async (name) => {
    if (!shelves.has(name)) shelves.set(name, new Map());
    const m = shelves.get(name);
    return {
      put: async (r, res) => {
        m.set(key(r), res);
      },
      add: async (r) => {
        m.set(key(r), await fetch(key(r)));
      },
      keys: async () => [...m.keys()],
    };
  };
  const caches = {
    open,
    keys: async () => [...shelves.keys()],
    delete: async (k) => shelves.delete(k),
    match: async (r) => {
      for (const m of shelves.values()) if (m.has(key(r))) return m.get(key(r)).clone();
      return undefined;
    },
  };
  const fetch = async (r) => {
    asked.push(key(r));
    if (!net.up) throw new TypeError('no network');
    return new Response(`fresh ${key(r)}`, { status: net.status });
  };
  const self = {
    registration: { scope: HERE },
    clients: { claim: async () => {} },
    addEventListener: (type, f) => {
      handlers[type] = f;
    },
  };
  vm.runInNewContext(source, { self, caches, fetch, URL, Response, AbortSignal, Promise, console });
  const life = async (type) => {
    let p;
    handlers[type]({
      waitUntil: (x) => {
        p = x;
      },
    });
    await p;
  };
  const ask = async (path, { method = 'GET', mode = 'no-cors' } = {}) => {
    let p = null;
    handlers.fetch({
      request: { url: new URL(path, HERE).href, method, mode },
      respondWith: (x) => {
        p = x;
      },
    });
    if (!p) return null;
    const r = await p;
    await new Promise((ok) => setImmediate(ok));
    return r;
  };
  return { shelves, asked, net, life, ask, caches };
}
const visited = async () => {
  const w = world();
  await w.life('install');
  await w.life('activate');
  return w;
};

test('offline: after the first visit the page and its files open without a network', async () => {
  const w = await visited();
  w.net.up = false;
  assert.equal(await (await w.ask('/', { mode: 'navigate' })).text(), `fresh ${HERE}`);
  assert.equal(await (await w.ask('/?quality=low', { mode: 'navigate' })).text(), `fresh ${HERE}`);
  assert.equal(await (await w.ask('/assets/world-bbbbbbbb.js')).text(), `fresh ${HERE}assets/world-bbbbbbbb.js`);
});

test('offline: with a network the page always comes fresh, built files never twice', async () => {
  const w = await visited();
  w.asked.length = 0;
  await w.ask('/', { mode: 'navigate' });
  await w.ask('/assets/index-aaaaaaaa.js');
  assert.deepEqual(w.asked, [HERE]);
  await w.ask('/assets/rare-cccccccc.woff2');
  await w.ask('/assets/rare-cccccccc.woff2');
  assert.deepEqual(w.asked, [HERE, `${HERE}assets/rare-cccccccc.woff2`]);
});

test('offline: ballots, how the vote went and other people’s names never pass through the worker', async () => {
  const w = await visited();
  for (const path of ['/api/me', '/api/stats', '/api/health', '/api/globes/abc123']) assert.equal(await w.ask(path), null);
  for (const [path, method] of [
    ['/api/ballot', 'PUT'],
    ['/api/claim', 'POST'],
    ['/api/me', 'DELETE'],
  ])
    assert.equal(await w.ask(path, { method }), null);
  for (const mode of ['navigate', 'no-cors']) assert.equal(await w.ask('/draw', { mode }), null, 'the rules of the draw always come fresh');
  await w.ask('/?g=abc123', { mode: 'navigate' }); // a share link: its page carries the owner's first name
  for (const m of w.shelves.values()) for (const k of m.keys()) assert.ok(!/g=|\/api\//.test(k), k);
  assert.equal(await (await w.caches.match(HERE)).text(), `fresh ${HERE}`);
});

test('offline: a server that is broken does not hide the globe, and old builds are cleared away', async () => {
  const w = await visited();
  w.net.status = 503;
  assert.equal(await (await w.ask('/', { mode: 'navigate' })).text(), `fresh ${HERE}`);
  await w.caches.open('dome-older');
  await w.caches.open('somebody-else');
  await w.life('activate');
  assert.deepEqual((await w.caches.keys()).sort(), ['dome-page', 'dome-v1', 'somebody-else']);
});
