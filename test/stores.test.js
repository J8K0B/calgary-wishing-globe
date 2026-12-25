// The two homes of the ballots, the server's and the browser's own: they have to behave alike. Then the browser's own by itself.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { USES } from '../shared/uses.js';
import { ApiStore } from '../src/store/api.js';
import { Keep } from '../src/store/keep.js';
import { createLocalStore } from '../src/store/local.js';
import { CHANGEOVER, DAY, HOUR, folder, makeClock, makeContext, makeStorage, startApp } from './helpers.js';

const failing = async (promise) => {
  try {
    await promise;
    return 'no failure';
  } catch (e) {
    return `${e.name} ${e.code}`;
  }
};
/** The answer to a sum like "(6 × 9) + 88 − 3". */
const solve = (question) => {
  const [a, b, c, d] = question.match(/\d+/g).map(Number);
  return String(a * b + c - d);
};

/** One browser for several visitors, who come back with their hat checks. Nobody draws there, so the test does. */
function localHome() {
  const clock = makeClock(),
    ctx = makeContext(clock),
    keep = new Keep(makeStorage()),
    store = createLocalStore(ctx, { keep });
  return {
    clock,
    settle: () => store.ledger.settle(() => 0),
    as: async (who) => {
      if (who.hatCheck && store.session?.visitorId !== who.id) await store.restore(who.hatCheck);
      return store;
    },
    open: () => createLocalStore(ctx, { keep }),
  };
}
/** One server, and a browser for each visitor. */
async function apiHome(t) {
  const g = await startApp(t, { pick: () => 0 }),
    browsers = new Map(),
    make = (keep = new Keep(makeStorage())) => new ApiStore(makeContext(g.clock), { keep, base: g.base });
  return {
    clock: g.clock,
    settle: () => {},
    as: async (who) => {
      if (!browsers.has(who.name)) browsers.set(who.name, make());
      return browsers.get(who.name);
    },
    open: (who) => make(browsers.get(who.name).keep),
  };
}

/** Everything a store can do, told as a list of what came back. Ids become names, so that two stores can be compared. */
async function story(home) {
  const told = [],
    names = new Map(),
    people = {},
    { clock } = home;
  const plain = (x) =>
    JSON.parse(JSON.stringify(x ?? null), (k, v) => {
      if (typeof v !== 'string') return v;
      if (k === 'question') return '<sum>';
      for (const [id, name] of names) if (v.includes(id)) v = v.replaceAll(id, `<${name}>`);
      return v;
    });
  const tell = async (what, promise) => {
    let out;
    try {
      out = await promise;
    } catch (e) {
      out = `${e.name} ${e.code}: ${e.message}`;
    }
    told.push([what, out]);
    return out;
  };
  const nobody = await home.as({ name: 'nobody' });
  await tell('nobody', Promise.resolve(nobody.session));
  await tell('nobody asks', nobody.me()).then(() => told.at(-1).splice(1, 1, 'refused')); // each in words of its own
  assert.equal(await failing(nobody.vote({ use: 'music' })), 'StoreError unauthorized');

  async function join(name) {
    const who = { name };
    people[name] = who;
    const store = await home.as(who),
      out = await store.register({ firstName: ` ${name} `, tz: 'America/Toronto' });
    Object.assign(who, { id: out.visitor.id, hatCheck: out.hatCheck, shareId: out.visitor.shareId });
    names.set(who.id, `id of ${name}`);
    names.set(who.shareId, `share of ${name}`);
    names.set(who.hatCheck, `hat check of ${name}`);
    told.push([`${name} joins`, out], ['session', store.session]);
    return store;
  }
  const votes = async (name, ballot) => tell(`${name} votes`, (await home.as(people[name])).vote(ballot));
  const looks = async (name) => tell(`${name} looks`, (await home.as(people[name])).me());

  for (const bad of ['', 'a@b.de', 'x'.repeat(30), undefined]) await tell(`called ${bad}`, nobody.register({ firstName: bad, tz: 'UTC' }));
  await join('Riley');
  await looks('Riley');
  await votes('Riley', { use: 'own', idea: '  A rink, with "lights"\n and =music ', why: 'x' });
  for (const wrong of [{ use: 'arena' }, { use: 'own' }, { use: 'own', idea: 'x'.repeat(61) }, { use: 'music', why: 'x'.repeat(141) }, {}])
    await votes('Riley', wrong);
  clock.time += 1000;
  await votes('Riley', { use: 'music', why: 'The sound' });
  await join('Sam');
  await votes('Sam', { use: 'sports' });
  await join('Noor');
  await votes('Noor', { use: 'own', idea: 'A place to rest', why: 'I want to die' });
  await join('Joss');
  const riley = await home.as(people.Riley);
  await tell('secret', riley.discover('gopher'));
  await tell('again', riley.discover('gopher'));
  await tell('no secret', riley.discover('<b>'));
  await looks('Riley');
  await tell('stats', riley.stats());
  await tell('own link', riley.link(people.Riley.shareId));
  await tell('no link', riley.link('nothere'));
  await tell('no globe', riley.globe('nothere'));
  await tell('no hat check', riley.restore('three wrong words'));
  await tell('no letter', riley.letterRead());
  await tell('no claim', riley.claim({ fullName: 'Riley Example' }));
  await tell('Sam opens the link', (await home.as(people.Sam)).link(people.Riley.shareId));
  await looks('Riley');

  clock.time = CHANGEOVER - 1;
  await looks('Riley');
  await votes('Riley', { use: 'dining' });
  await tell('stats', (await home.as(people.Riley)).stats());
  clock.time = CHANGEOVER;
  home.settle();
  for (const name of ['Riley', 'Sam', 'Noor', 'Joss']) await looks(name);
  await votes('Riley', { use: 'music' });
  await votes('Joss', { use: 'music' });
  await tell('stats', (await home.as(people.Riley)).stats());
  clock.time += HOUR;
  await tell('read', (await home.as(people.Riley)).letterRead());
  await looks('Riley');
  const winner = await home.as(people.Riley),
    letter = {
      fullName: 'Riley Example',
      contact: 'riley@example.org',
      inside: 'The Dome,\nlit',
      plaque: '',
      answer: solve((await winner.me()).outcome.claim.question),
      shown: true,
    };
  for (const wrong of [{ fullName: '' }, { contact: 'x' }, { answer: '1' }, { inside: 'x'.repeat(281) }])
    await tell('claim', winner.claim({ ...letter, ...wrong }));
  await tell('claim', winner.claim(letter));
  await looks('Riley');
  await tell('not his', (await home.as(people.Sam)).claim(letter));
  await looks('Sam');
  await tell('globe', (await home.as(people.Sam)).globe(people.Riley.shareId));
  clock.time += DAY;
  const back = await home.as(people.Noor);
  await back.leave();
  await tell('left', Promise.resolve(back.session));
  assert.equal(await failing(back.me()), 'StoreError unauthorized');
  await tell('back', back.restore(people.Noor.hatCheck.toUpperCase().replaceAll('-', ' ')));
  told.push(['session', back.session]);
  const sam = await home.as(people.Sam);
  await tell('erase', sam.erase());
  told.push(['session', sam.session]);
  assert.equal(await failing(sam.me()), 'StoreError unauthorized');
  await tell('hat check of nobody', sam.restore(people.Sam.hatCheck));
  await looks('Riley');
  await tell('stats', (await home.as(people.Riley)).stats());
  told.push(['next visit', home.open(people.Riley).session?.visitorId]);
  return plain(told);
}

test('both stores tell the same story, word for word', async (t) => {
  const local = await story(localHome()),
    api = await story(await apiHome(t));
  assert.equal(local.length, api.length);
  for (let i = 0; i < api.length; i++) assert.deepEqual(local[i], api[i], `step ${i}: ${api[i][0]}`);
  const find = (what, n = 0) => api.filter(([k]) => k === what)[n][1];
  assert.equal(find('nobody'), null);
  assert.match(find('called '), /^StoreError invalid-name: /);
  assert.equal(find('Riley votes').ballot.idea, 'A rink, with "lights" and =music');
  assert.match(find('Riley votes', 1), /^StoreError invalid-use/);
  assert.match(find('Riley votes', 2), /^StoreError invalid-idea/);
  assert.deepEqual(
    [find('Riley votes', 6).ballot.number, find('Riley votes', 6).ballot.use, find('Riley votes', 6).ballot.idea],
    [1, 'music', ''],
  );
  assert.equal(find('Noor votes').ballot.flag, 'care');
  assert.deepEqual([find('stats').voterCount, find('stats').results], [3, null]);
  assert.match(find('no letter'), /not-found/);
  assert.match(find('no claim'), /not-yours/);
  assert.deepEqual([find('Riley looks', 2).visitor.friends, find('Riley looks', 2).visitor.friendsVoted], [1, 1]);
  assert.equal(find('Riley looks', 3).outcome, null, 'one millisecond before the changeover');
  assert.equal(find('Riley votes', 7).ballot.use, 'dining', 'which is still in time');
  assert.deepEqual(
    ['Riley', 'Sam', 'Noor', 'Joss'].map((name) => find(`${name} looks`, name === 'Riley' ? 4 : 0).outcome.you),
    ['won', 'voted', 'voted', 'missed'],
  );
  assert.match(find('Riley votes', 8), /^StoreError closed/);
  assert.equal(find('stats', 2).results.length, USES.length);
  assert.deepEqual(find('claim', 4).outcome.claim, {
    question: '<sum>',
    sentAt: '2027-01-01T07:00:00.000Z',
    inside: 'The Dome,\nlit',
    plaque: 'Riley',
    shown: true,
  });
  assert.deepEqual(find('Sam looks', 1).outcome.winner, { firstName: 'Riley' });
  assert.deepEqual(find('globe'), { firstName: 'Riley', since: new Date(CHANGEOVER - 10 * DAY).toISOString(), brandCount: 1, voted: true });
  assert.deepEqual(Object.keys(find('session')).sort(), ['firstName', 'hatCheck', 'shareId', 'since', 'visitorId']);
  assert.match(find('hat check of nobody'), /not-found/);
  assert.equal(find('next visit'), '<id of Riley>');
});

test('only the server’s ballots are counted, and both stores say so', async (t) => {
  const g = await startApp(t),
    api = new ApiStore(makeContext(g.clock), { keep: new Keep(makeStorage()), base: g.base }),
    local = createLocalStore(makeContext(g.clock), { keep: new Keep(makeStorage()) });
  assert.deepEqual([api.kind, api.counted, local.kind, local.counted], ['api', true, 'local', false]);
  await api.guest('Riley');
  assert.deepEqual([api.kind, api.counted], ['local', false], 'a guest on the server’s page votes for nobody but themselves');
});

// ---------------------------------------------------------------- the store in the browser

test('without a server nobody is drawn: New Year brings the letter, and no winner', async () => {
  const clock = makeClock(),
    store = createLocalStore(makeContext(clock), { keep: new Keep(makeStorage()) });
  await store.register({ firstName: 'Riley', tz: 'UTC' });
  await store.vote({ use: 'music' });
  clock.time = CHANGEOVER + HOUR;
  const { outcome } = await store.me();
  assert.deepEqual([outcome.you, outcome.drawn, outcome.winner, outcome.claim, outcome.voters], ['voted', false, null, null, 1]);
  assert.deepEqual(
    (await store.stats()).results.filter((r) => r.votes),
    [{ use: 'music', votes: 1 }],
  );
});

test('LocalStore survives a storage that is full, closed or full of nonsense', async () => {
  for (const storage of [makeStorage({ room: 120 }), makeStorage({ closed: true }), null]) {
    const store = createLocalStore(makeContext(), { keep: new Keep(storage) });
    await store.register({ firstName: 'Riley', tz: 'UTC' });
    await store.vote({ use: 'music' });
    await store.discover('gopher');
    const me = await store.me();
    assert.deepEqual([me.visitor.firstName, me.ballot.use, me.discoveries.length], ['Riley', 'music', 1]);
  }
  for (const nonsense of ['{', 'null', '[]', '7', '{"ballots":7,"visitors":[null,{"id":3}],"draws":[{}],"wishes":[{"id":"w_1"}]}']) {
    const storage = makeStorage();
    storage.map.set('dome:globe', nonsense);
    storage.map.set('dome:session', nonsense);
    const store = createLocalStore(makeContext(), { keep: new Keep(storage) });
    assert.equal(store.session, null);
    await store.register({ firstName: 'Riley', tz: 'UTC' });
    assert.equal((await store.me()).visitor.firstName, 'Riley');
  }
});

test('LocalStore: what one tab writes, the other sees; the last one to leave takes everything along', async () => {
  const storage = makeStorage(),
    clock = makeClock(),
    one = createLocalStore(makeContext(clock), { keep: new Keep(storage) });
  await one.register({ firstName: 'Riley', tz: 'UTC' });
  await one.vote({ use: 'music' });
  const two = createLocalStore(makeContext(clock), { keep: new Keep(storage) });
  assert.equal(two.session.firstName, 'Riley');
  assert.equal((await two.me()).ballot.use, 'music');
  await two.vote({ use: 'sports' });
  assert.deepEqual([(await one.me()).ballot.use, (await one.me()).ballot.number], ['sports', 1]);
  await two.leave();
  await two.register({ firstName: 'Sam', tz: 'UTC' });
  assert.equal((await two.vote({ use: 'music' })).ballot.number, 2);
  assert.equal(one.session.firstName, 'Sam');
  const words = JSON.parse(storage.map.get('dome:globe')).visitors[0].hat_check;
  await one.erase();
  await one.restore(words);
  assert.equal((await one.me()).visitor.firstName, 'Riley');
  await one.erase();
  assert.deepEqual([...storage.map.keys()], [], 'nothing remains');
});

test('a guest leaves no trace, neither in this browser nor on the server', async (t) => {
  const storage = makeStorage(),
    clock = makeClock(),
    home = createLocalStore(makeContext(clock), { keep: new Keep(storage) });
  await home.register({ firstName: 'Riley', tz: 'UTC' });
  await home.vote({ use: 'music' });
  const before = JSON.stringify([...storage.map]);
  const g = await startApp(t),
    { said } = g,
    stores = [
      createLocalStore(makeContext(clock, '?guest=Sam'), { keep: new Keep(storage) }),
      new ApiStore(makeContext(clock, '?guest=Sam'), { keep: new Keep(makeStorage()), base: g.base }),
    ];
  for (const store of stores) {
    const { visitor } = await store.guest('Sam');
    assert.equal(visitor.firstName, 'Sam');
    assert.equal(store.kind, 'local');
    assert.equal((await store.vote({ use: 'sports' })).ballot.number, 1);
    await store.discover('gopher');
    assert.equal((await store.me()).ballot.use, 'sports');
    assert.deepEqual([store.session.firstName, store.session.hatCheck], ['Sam', undefined]);
    await store.link('nothere').catch(() => {});
  }
  assert.equal(JSON.stringify([...storage.map]), before);
  assert.equal(said.length, 0);
  assert.equal(stores[1].keep.storage.map.size, 0);
  assert.equal((await g.call('GET', 'stats')).body.visitorCount, 0);
  await stores[0].erase();
  assert.equal(stores[0].session, null);
  assert.equal(JSON.stringify([...storage.map]), before);
});

for (const [demo, you, voters] of [
  ['1', 'missed', 141],
  ['voted', 'voted', 142],
  ['won', 'won', 142],
])
  test(`?demo=${demo} shows the letter "${you}", and touches nothing that is really kept`, async () => {
    const storage = makeStorage();
    storage.map.set('dome:else', 'mine');
    for (const guest of [false, true]) {
      const clock = makeClock(CHANGEOVER + HOUR),
        store = createLocalStore(makeContext(clock, `?demo=${demo}`), { keep: new Keep(storage) });
      await (guest ? store.guest('Riley') : store.register({ firstName: 'Riley', tz: 'UTC' }));
      const { outcome, ballot } = await store.me(),
        stats = await store.stats();
      assert.deepEqual([outcome.you, outcome.drawn, outcome.voters, stats.voterCount], [you, true, voters, voters]);
      assert.equal(ballot?.number ?? null, demo === '1' ? null : 142);
      assert.equal(
        outcome.results.reduce((n, r) => n + r.votes, 0),
        voters,
      );
      if (you === 'won') {
        const sent = await store.claim({
          fullName: 'Riley Example',
          contact: '403 555 0123',
          answer: solve(outcome.claim.question),
          shown: true,
        });
        assert.ok(sent.outcome.claim.sentAt);
        assert.deepEqual((await store.stats()).winner, { firstName: 'Riley' });
      } else assert.equal(outcome.claim, null);
    }
    assert.deepEqual([...storage.map], [['dome:else', 'mine']]);
  });

test('?demo=1 before New Year: a full hat, no results, and the visitor’s own vote joins it', async () => {
  const store = createLocalStore(makeContext(makeClock(), '?demo=1'), { keep: new Keep(makeStorage()) });
  await store.register({ firstName: 'Riley', tz: 'UTC' });
  assert.deepEqual([(await store.stats()).voterCount, (await store.stats()).results, (await store.me()).outcome], [141, null, null]);
  assert.equal((await store.vote({ use: 'music' })).ballot.number, 142);
  assert.equal(await failing(store.vote({ use: 'nothing' })), 'StoreError invalid-use');
  assert.equal((await store.stats()).voterCount, 142, 'a refusal does not send the crowd away');
});

test('without a server a share link shows its globe in another browser, and cannot be read by eye', async () => {
  const here = createLocalStore(makeContext(), { keep: new Keep(makeStorage()) }),
    there = createLocalStore(makeContext(), { keep: new Keep(makeStorage()) });
  for (const firstName of ['Riley', '愛子', 'Zoë', 'محمد']) {
    const { visitor } = await here.register({ firstName, tz: 'UTC' }),
      id = visitor.shareId;
    assert.match(id, /^[\w.-]+$/);
    assert.equal(encodeURIComponent(id), id);
    assert.ok(!id.includes(btoa(unescape(encodeURIComponent(firstName))).slice(0, 5)) && !id.toLowerCase().includes('riley'));
    assert.equal(here.session.shareId, id);
    assert.equal((await here.me()).visitor.shareId, id);
    const g = await there.globe(id);
    assert.equal(g.firstName, firstName);
    assert.equal(g.since.slice(0, 10), visitor.since.slice(0, 10));
    assert.deepEqual([g.voted, (await here.globe(id)).voted], [null, false], 'from afar nobody can say');
    await there.register({ firstName: 'Sam', tz: 'UTC' });
    await there.link(id); // nobody to connect, and no fuss
  }
  for (const id of ['x.y', 'abc.!!!', '.', '', 'a.'.repeat(50), 'dwp388v3pzxdbk.AAAA'])
    assert.equal(await failing(there.globe(id)), 'StoreError not-found', id);
});

test('a globe that lives in the browser has the words on a ballot read beside the page, so that the snow goes on falling', async (t) => {
  const asked = [],
    said = [];
  let answer = (w) => w.onmessage({ data: 'care' });
  t.after(() => {
    delete globalThis.Worker;
    delete globalThis.self;
  });
  globalThis.Worker = class {
    constructor(url) {
      this.url = String(url);
      asked.push(this);
    }
    postMessage(data) {
      this.data = data;
      setImmediate(() => answer(this));
    }
    terminate() {
      this.over = true;
    }
  };
  const store = createLocalStore(makeContext(), { keep: new Keep(makeStorage()) }),
    flagOf = async (o) => (await store.vote({ use: 'own', ...o })).ballot.flag;
  await store.register({ firstName: 'Riley', tz: 'UTC' });
  await store.vote({ use: 'music' });
  assert.equal(asked.length, 0, 'a ballot without words needs no reader');
  assert.equal(await flagOf({ idea: ' A rink ', why: ' Ice ' }), 'care', 'what it says counts');
  assert.deepEqual(asked[0].data, ['A rink\nIce']);
  assert.ok(asked[0].over);
  answer = (w) => w.onerror();
  assert.equal(await flagOf({ idea: 'I want to die' }), 'care', 'if it cannot be had, the page reads by itself');
  assert.equal(await flagOf({ idea: 'A rink' }), '');
  globalThis.self = { postMessage: (m) => said.push(m) };
  await import(asked[0].url);
  for (const text of ['A rink\nIce', 'A rink\nI want to die']) globalThis.self.onmessage({ data: [text] });
  assert.deepEqual(said, ['', 'care']);
});

test('the first ballot on a fresh server keeps nobody waiting: the long patterns that read it were compiled before', async (t) => {
  // In a process of its own, where nothing is compiled yet, and by its processor time, which does not depend on what else this machine is doing.
  const program = `const { createApp } = await import('./server/app.js'), { store } = createApp({ dataDir: ${JSON.stringify(folder(t))} }), { visitorId } = await store.register({ firstName: 'Riley' }), from = process.cpuUsage();
    await store.run((l) => l.cast(visitorId, { use: 'own', idea: 'A violin hall' })); const { user, system } = process.cpuUsage(from); console.log((user + system) / 1000); process.exit();`;
  const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', program], {
    cwd: fileURLToPath(new URL('../', import.meta.url)),
    env: { ...process.env, CHANGEOVER_AT: '2090-01-01' },
  });
  assert.ok(Number(stdout.trim().split('\n').at(-1)) < 100, `${stdout.trim()} ms`);
});
