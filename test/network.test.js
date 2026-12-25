// The store that talks to the server, on a line that misbehaves, and which of the two stores the page takes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiStore } from '../src/store/api.js';
import { createStore } from '../src/store/index.js';
import { Keep } from '../src/store/keep.js';
import { makeClock, makeContext, makeStorage } from './helpers.js';

const failing = async (promise) => {
  try {
    await promise;
    return 'no failure';
  } catch (e) {
    return `${e.name} ${e.code}`;
  }
};
/** An ApiStore whose network can be told to misbehave: one answer after the other, and the last one for good. */
function shaky(answers, storage = makeStorage()) {
  const calls = [],
    net = { answers, calls };
  const fetch = async (url, { method = 'GET', headers = {}, body, signal } = {}) => {
    calls.push({ path: `${method} ${url.pathname}`, headers, body });
    const a = net.answers.length > 1 ? net.answers.shift() : net.answers[0];
    if (a === 'down') throw new TypeError('Failed to fetch');
    if (a === 'slow')
      return new Promise((_, fail) => {
        signal.addEventListener('abort', () => fail(signal.reason));
      });
    const [status, data] = a;
    return new Response(status === 204 ? null : typeof data === 'string' ? data : JSON.stringify(data), { status });
  };
  return Object.assign(net, {
    storage,
    store: new ApiStore(makeContext(), { keep: new Keep(storage), base: 'http://globe.example/api/', fetch, patience: 40, pauses: [1, 1] }),
  });
}
const SESSION = {
  api: { token: 't1', visitorId: 'v_1', firstName: 'Riley', since: '2026-12-01T00:00:00.000Z', shareId: 's1', hatCheck: 'a-b-c' },
};
const signedIn = () => {
  const s = makeStorage();
  s.map.set('dome:session', JSON.stringify(SESSION));
  return s;
};
const BALLOT = { number: 7, use: 'music', idea: '', why: 'The sound', flag: '', castAt: '', changedAt: '' },
  ME = {
    visitor: {
      id: 'v_1',
      firstName: 'Riley',
      since: '2026-12-01T00:00:00.000Z',
      shareId: 's1',
      brandCount: 0,
      friends: 0,
      friendsVoted: 0,
    },
    ballot: BALLOT,
    outcome: null,
    discoveries: [],
  },
  refused = [401, { error: { code: 'unauthorized', message: 'no' } }];

test('a refused token is renewed with the hat check, or forgotten and said so', async () => {
  const lucky = shaky([refused, [200, { visitorId: 'v_1', token: 't2' }], [200, ME]], signedIn());
  assert.equal((await lucky.store.me()).visitor.firstName, 'Riley');
  assert.deepEqual(
    lucky.calls.map((c) => c.path),
    ['GET /api/me', 'POST /api/sessions', 'GET /api/me'],
  );
  assert.equal(lucky.calls[2].headers.authorization, 'Bearer t2');
  assert.deepEqual([JSON.parse(lucky.storage.map.get('dome:session')).api.token, lucky.store.session.hatCheck], ['t2', 'a-b-c']);
  const gone = shaky([refused, [404, { error: { code: 'not-found', message: 'no' } }]], signedIn());
  gone.storage.map.set('dome:me', JSON.stringify(ME));
  assert.equal(await failing(gone.store.me()), 'StoreError unauthorized');
  assert.equal(gone.store.session, null);
  assert.equal(gone.storage.map.size, 0, 'nothing of the visitor is left in this browser');
  const tunnel = shaky([refused, 'down'], signedIn());
  assert.equal(await failing(tunnel.store.vote({ use: 'music' })), 'StoreError offline');
  assert.equal(tunnel.store.session.firstName, 'Riley', 'a bad line forgets nobody');
  assert.equal(tunnel.store.session.token, undefined);
});

test('what can be sent twice is tried again, and the last answer is kept for a bad line', async () => {
  const wobbly = shaky(['down', [502, 'Bad gateway'], [200, ME]], signedIn());
  assert.equal((await wobbly.store.me()).ballot.number, 7);
  assert.equal(wobbly.calls.length, 3);
  wobbly.answers = ['down'];
  const last = await wobbly.store.me();
  assert.deepEqual([last.offline, last.ballot.use], [true, 'music']);
  // a ballot stays the same ballot, so it is worth another try
  wobbly.answers = ['down', [200, { ballot: { ...BALLOT, use: 'sports' } }], 'down'];
  wobbly.calls.length = 0;
  assert.equal((await wobbly.store.vote({ use: 'sports' })).ballot.use, 'sports');
  assert.deepEqual(
    wobbly.calls.map((c) => [c.path, c.body]),
    Array(2).fill(['PUT /api/ballot', '{"use":"sports","idea":"","why":""}']),
  );
  assert.equal((await wobbly.store.me()).ballot.use, 'sports', 'and the browser remembers what was changed');
  for (const answer of ['down', 'slow', [500, { error: { code: 'internal', message: 'x' } }], [200, '<html>'], [503, '']]) {
    const net = shaky([answer], signedIn());
    assert.equal(await failing(net.store.vote({ use: 'music' })), 'StoreError offline', String(answer));
    assert.equal(net.calls.length, 3);
    net.calls.length = 0;
    assert.equal(await failing(net.store.register({ firstName: 'Riley' })), 'StoreError offline');
    assert.equal(net.calls.length, 1, 'signing up twice would make two visitors');
  }
  const fresh = shaky(['down'], signedIn());
  assert.equal(await failing(fresh.store.me()), 'StoreError offline');
  const limited = shaky([[429, { error: { code: 'rate-limited', message: 'x' } }]], signedIn());
  assert.equal(await failing(limited.store.me()), 'StoreError rate-limited');
  assert.equal(limited.calls.length, 1, 'who is asked to wait does not ask at once');
  limited.storage.map.set('dome:me', JSON.stringify(ME));
  assert.equal((await limited.store.me()).ballot.number, 7, 'and sees meanwhile what the server said last');
});

test('the claim is sent once, and what the browser keeps of it is only what the server tells', async () => {
  const outcome = {
      you: 'won',
      drawn: true,
      claim: { question: '(6 × 9) + 88 − 3', sentAt: 'now', inside: 'x', plaque: 'R', shown: false },
    },
    net = shaky([[200, ME]], signedIn()),
    form = { fullName: 'Quentina Example', contact: 'q@example.org', inside: 'x', plaque: 'R', answer: '139', shown: false };
  await net.store.me();
  net.answers = ['down'];
  net.calls.length = 0;
  assert.equal(await failing(net.store.claim(form)), 'StoreError offline');
  assert.equal(net.calls.length, 1);
  net.answers = [[200, { outcome }]];
  assert.deepEqual(await net.store.claim(form), { outcome });
  net.answers = ['down'];
  assert.deepEqual((await net.store.me()).outcome, outcome);
  assert.doesNotMatch(JSON.stringify([...net.storage.map]), /Quentina|q@example/);
});

test('leaving and erasing: this browser keeps nothing, and a deletion that did not arrive is not claimed', async () => {
  const net = shaky([[200, ME]], signedIn());
  await net.store.me();
  net.answers = ['down'];
  assert.equal(await failing(net.store.erase()), 'StoreError offline');
  assert.equal(net.store.session.firstName, 'Riley');
  net.answers = [[204]];
  await net.store.erase();
  assert.deepEqual([net.store.session, net.storage.map.size], [null, 0]);
  // it did arrive, and only the answer was lost: whoever tries again hears so
  const nobody = [refused, [404, { error: { code: 'not-found', message: 'no' } }]],
    lost = shaky(['down'], signedIn());
  assert.equal(await failing(lost.store.erase()), 'StoreError offline');
  lost.answers = [...nobody];
  assert.equal(await failing(lost.store.erase()), 'no failure');
  assert.deepEqual([lost.store.session, lost.storage.map.size], [null, 0]);
  const strange = shaky([...nobody], signedIn());
  assert.equal(await failing(strange.store.erase()), 'StoreError unauthorized', 'nobody has asked for it before');
  const other = shaky([[200, ME]], signedIn());
  await other.store.me();
  other.calls.length = 0;
  await other.store.leave();
  assert.deepEqual([other.store.session, other.storage.map.size, other.calls.length], [null, 0, 0]);
});

// ---------------------------------------------------------------- which store

/** A page at this address, with this storage. */
function page(t, baseURI) {
  const real = {
    fetch: globalThis.fetch,
    document: globalThis.document,
    storage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'),
  };
  t.after(() => {
    globalThis.fetch = real.fetch;
    globalThis.document = real.document;
    if (real.storage) Object.defineProperty(globalThis, 'localStorage', real.storage);
    else delete globalThis.localStorage;
  });
  globalThis.document = { baseURI };
  return (storage) => Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

test('createStore: the server if it answers, this browser if not', async (t) => {
  const keepIn = page(t, 'http://globe.example/shelf/?g=abc'),
    asked = [];
  const choose = async (answer, storage = makeStorage(), search = '') => {
    keepIn(storage);
    globalThis.fetch = async (url) => {
      asked.push(String(url));
      if (answer === 'down') throw new TypeError('down');
      return new Response(answer[1], { status: answer[0] });
    };
    return (await createStore(makeContext(makeClock(), search))).kind;
  };
  assert.equal(await choose([200, '{"ok":true,"version":"1.0.0"}']), 'api');
  assert.deepEqual(asked, ['http://globe.example/shelf/api/health']);
  assert.equal(await choose('down'), 'local');
  assert.equal(await choose([200, '<!doctype html>']), 'local', 'a host that answers everything with the page');
  assert.equal(await choose([404, 'no']), 'local');
  assert.equal(await choose([200, '{"ok":false}']), 'local');
  const wait = '{"error":{"code":"rate-limited","message":"Too many requests."}}';
  assert.equal(await choose([429, wait]), 'api', 'a server that asks to wait is there, and a ballot kept in this browser would not count');
  assert.equal(await choose([429, 'Slow down'], signedIn()), 'api', 'somebody in front of the server may say it in other words');
  assert.equal(await choose([200, '{"ok":true}'], makeStorage(), '?store=local'), 'local');
  assert.equal(await choose('down', signedIn()), 'api', 'somebody the server knows is not sent to an empty globe by a bad line');
  assert.equal(await choose([404, 'no'], signedIn()), 'local', 'but there is no server here');
  assert.equal(await choose('down', makeStorage({ closed: true })), 'local');
});

test('a server that answers late is still found, and the clock agrees with it', async (t) => {
  page(t, 'http://globe.example/')(makeStorage());
  let asked = 0;
  const said = [];
  const health = () => new Response('{"ok":true,"version":"1.0.0"}', { status: 200, headers: { date: 'Fri, 01 Jan 2027 05:58:10 GMT' } }),
    ctx = () => {
      const c = makeContext(makeClock());
      c.clock.agree = (ms) => said.push(ms);
      return c;
    };
  globalThis.fetch = async () => {
    if (!asked++) throw new TypeError('lost behind other files');
    return health();
  };
  const store = await createStore(ctx());
  assert.equal(store.kind, 'local', 'nobody waits at the door');
  assert.equal((await store.meanwhile)?.kind, 'api', 'but it has been asked again');
  assert.ok(Math.abs(said[0] - Date.parse('2027-01-01T05:58:10.500Z')) < 400, String(said[0]));
  globalThis.fetch = async () => {
    throw new TypeError('down');
  };
  assert.equal(await (await createStore(ctx())).meanwhile, null);
  globalThis.fetch = async () => new Response('no', { status: 404 });
  assert.equal((await createStore(ctx())).meanwhile, undefined, 'a host for static files has said all there is to say');
});
