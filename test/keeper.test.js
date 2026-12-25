// What can happen to the files while the globe runs, and while it does not: slips of the keeper's pen, old copies, crashes, and people who leave.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, unlinkSync } from 'node:fs';
import { hostname } from 'node:os';
import { test } from 'node:test';
import { ApiStore } from '../src/store/api.js';
import { Keep } from '../src/store/keep.js';
import { CHANGEOVER, DAY, HOUR, code, makeContext, makeStorage, startApp } from './helpers.js';

const aside = (g, name) => readdirSync(g.dataDir).filter((f) => f.startsWith(`${name}.unreadable-`)),
  as = (g, v) => (method, path, body) => g.call(method, path, { token: v.token, body });
/** The same folder, after a restart. */
const restart = async (t, g, options) => {
  await g.stop();
  return startApp(t, { dataDir: g.dataDir, clock: g.clock, ...options });
};
const without = (g, name, part) =>
  g.edit(name, (s) =>
    s
      .split('\n')
      .filter((l) => !l.includes(part))
      .join('\n'),
  );

// ---------------------------------------------------------------- the files are the source of truth

test('a ballot with commas, "quotes" and a leading = reads back unchanged, and cannot run as a formula', async (t) => {
  const g = await startApp(t),
    texts = ['=1+1, "music" and more', "'=x", "'tis the season", '+49, a call', '-5 on ice', '@home', '"', 'a, b; c d', "''"];
  for (const [i, why] of texts.entries()) {
    const v = await g.visitor(`V${'abcdefghij'[i]}`, { use: 'own', idea: `=${i}, "rink"`, why });
    assert.deepEqual([v.ballot.why, v.ballot.idea], [why, `=${i}, "rink"`]);
    assert.equal((await v.me()).ballot.why, why);
    assert.equal(g.rows('ballots').at(-1).why, why);
  }
  assert.match(g.read('ballots'), /,"'=1\+1, ""music"" and more",/);
  const again = await restart(t, g);
  assert.equal((await again.call('GET', 'stats')).body.voterCount, 9);
  assert.equal(again.rows('ballots')[0].why, texts[0]);
});

test('nobody can write a row into a file from within a ballot or a name', async (t) => {
  const g = await startApp(t),
    row = '2,2026-12-01T00:00:00.000Z,2026-12-01T00:00:00.000Z,v_zzzzzzzzzzzzzzzz,Sam,music,,,active,',
    riley = await g.visitor('Riley', { use: 'own', idea: `x\n${row.slice(0, 40)}`, why: `"\r\n${row}\r\n"` });
  assert.deepEqual(code(await g.call('POST', 'visitors', { body: { firstName: `Sam\n${row}` } })), [400, 'invalid-name']);
  const again = await restart(t, g);
  assert.equal((await again.call('GET', 'stats')).body.voterCount, 1);
  assert.equal((await as(again, riley)('GET', 'me')).body.ballot.why.includes('v_zzzz'), true, 'it stays what it is, a line of text');
  assert.equal(again.read('ballots').trim().split('\n').length, 2);
});

test('hand edits show at the next request: void, back again, another choice, another name, a deleted row', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music'),
    sam = await g.visitor('Sam', 'sports'),
    noor = await g.visitor('Noor', 'community'),
    count = async () => (await g.call('GET', 'stats')).body.voterCount;
  g.edit('ballots', (s) => s.replace(/(sports.*),active,/, '$1,void,'));
  assert.equal(await count(), 2);
  assert.equal((await sam.me()).ballot.use, 'sports', 'its owner still sees it');
  g.edit('ballots', (s) => s.replace(',void,', ',active,'));
  assert.equal(await count(), 3);
  g.edit('ballots', (s) => s.replace('community', 'A home for music'));
  assert.equal((await noor.me()).ballot.use, 'music');
  g.edit('visitors', (s) => s.replace('Riley', 'Ryley'));
  assert.equal((await riley.me()).visitor.firstName, 'Ryley');
  without(g, 'ballots', riley.visitorId);
  assert.equal((await riley.me()).ballot, null);
  assert.equal(await count(), 2);
  assert.equal((await riley.vote('dining')).body.ballot.number, 4, 'and may vote again');
  assert.deepEqual(g.warned, []);
});

test('a spreadsheet in another country turns the columns round, and the globe goes on in its way', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', { use: 'own', idea: 'Ice; and light', why: 'x' }),
    [row] = g.rows('ballots'),
    columns = Object.keys(row).reverse();
  g.write('ballots', `\ufeff${columns.join(';')};note\r\n${columns.map((c) => `"${row[c]}"`).join(';')};call her\r\n\r\n;;;\r\n`);
  assert.equal((await riley.me()).ballot.idea, 'Ice; and light');
  await g.visitor('Sam', { use: 'own', idea: 'Snow; much of it' });
  assert.match(g.read('ballots'), /^\ufeffflag;status;why;idea;.*;note\r\n.*;call her\r\n\r\n;;;\r\n;active;;"Snow; much of it";own;Sam;/s);
  assert.deepEqual(g.warned, []);
});

test('somebody saves a file in the very moment a ballot is cast: nothing is lost or doubled', async (t) => {
  const g = await startApp(t);
  await g.visitor('Riley', { use: 'music', why: 'Loud' });
  const sam = await g.visitor('Sam'),
    { files } = g.app.store,
    write = files.write.bind(files);
  files.write = (...a) => {
    files.write = write;
    g.edit('ballots', (s) => s.replace('Loud', 'Loud and clear'));
    return write(...a);
  };
  assert.equal((await sam.vote('sports')).status, 200);
  assert.deepEqual(
    g.rows('ballots').map((b) => [b.number, b.why]),
    [
      ['1', 'Loud and clear'],
      ['2', ''],
    ],
  );
  assert.deepEqual(g.warned, []);
});

// ---------------------------------------------------------------- a slip of the pen

test('a quote that was never closed costs one row, and nobody is forgotten at the next start', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music'),
    sam = await g.visitor('Sam', 'sports');
  await g.stop();
  const kofi = 'v_zzzzzzzzzzzzzzzz,2026-12-23T06:00:00.000Z,"Kofi\n',
    boat = '3,2026-12-23T06:00:00.000Z,2026-12-23T06:00:00.000Z,v_zzzzzzzzzzzzzzzz,Kofi,own,"A boat\n';
  g.edit('visitors', (s) => s + kofi);
  g.edit('ballots', (s) => s + boat);
  const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock }),
    me = await as(again, riley)('GET', 'me');
  assert.deepEqual([me.status, me.body.ballot.use], [200, 'music']);
  assert.equal((await again.call('POST', 'sessions', { body: { hatCheck: sam.hatCheck } })).status, 200);
  assert.equal(again.warned.filter((w) => /cannot be read, all other rows can/.test(w)).length, 2);
  assert.doesNotMatch(again.warned.join(), /Kofi|boat|Riley/);
  assert.equal((await again.call('GET', 'stats')).body.voterCount, 3, 'what can still be read of the torn ballot counts');
  await again.visitor('Mei', 'dining'); // now the globe has written, and the torn rows had to go somewhere
  assert.ok(again.read(aside(g, 'visitors')[0]).endsWith(kofi));
  assert.ok(again.read(aside(g, 'ballots')[0]).endsWith(boat));
  assert.equal(again.rows('ballots').length, 4);
});

test('a broken file is never overwritten, and the globe goes on with what it knew', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music');
  g.write('ballots', 'oops');
  assert.equal((await riley.me()).ballot.use, 'music');
  assert.equal(g.read('ballots'), 'oops');
  assert.equal(g.warned.length, 1);
  assert.doesNotMatch(g.warned.join(), /Riley|music/i);
  await g.visitor('Sam', 'sports');
  assert.equal(g.rows('ballots').length, 2);
  assert.equal(g.read(aside(g, 'ballots')[0]), 'oops');
});

test('if a whole file cannot be read at the start, the globe stays closed until it is mended, and no browser forgets its visitor', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music'),
    good = g.read('visitors'),
    storage = makeStorage(),
    browser = (base) => new ApiStore(makeContext(g.clock), { keep: new Keep(storage), base, patience: 2000, pauses: [1, 1] });
  storage.map.set(
    'dome:session',
    JSON.stringify({
      api: {
        token: riley.token,
        visitorId: riley.visitorId,
        firstName: 'Riley',
        since: '',
        shareId: riley.shareId,
        hatCheck: riley.hatCheck,
      },
    }),
  );
  await browser(g.base).me();
  await g.stop();
  g.edit('visitors', (s) => s.replace('first_name', 'id'));
  const slip = g.read('visitors'),
    again = await startApp(t, { dataDir: g.dataDir, clock: g.clock }),
    at = browser(again.base);
  assert.deepEqual(code(await as(again, riley)('GET', 'me')), [503, 'mending']);
  assert.deepEqual(code(await again.call('POST', 'visitors', { body: { firstName: 'Kofi' } })), [503, 'mending']);
  assert.equal((await again.call('GET', 'health')).status, 200);
  assert.equal(g.read('visitors'), slip, 'the file is left as it is');
  assert.equal(again.warned.length, 1);
  const known = await at.me();
  assert.deepEqual([known.offline, known.ballot.use, at.session.hatCheck], [true, 'music', riley.hatCheck]);
  g.write('visitors', good);
  assert.equal((await at.me()).offline, undefined, 'it opens by itself');
});

test('a file that cannot be read at midnight holds up the draw, and nobody is left out of it', async (t) => {
  const g = await startApp(t, { pick: (n) => n - 1 });
  await g.visitor('Riley', 'music');
  await g.visitor('Sam', 'sports');
  await g.stop();
  const good = g.read('ballots');
  g.write('ballots', 'number;oops\n');
  g.clock.time = CHANGEOVER;
  const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: (n) => n - 1 });
  assert.deepEqual(code(await again.call('GET', 'stats')), [503, 'mending']);
  assert.equal(again.read('draws'), '');
  g.write('ballots', good);
  assert.equal((await again.call('GET', 'stats')).status, 200);
  assert.deepEqual([again.rows('draws')[0].first_name, again.rows('draws')[0].voters], ['Sam', '2']);
});

// ---------------------------------------------------------------- old copies

test('an old copy saved over newer rows forgets nobody the first time, and what is taken out on purpose is gone', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music'),
    old = ['visitors', 'ballots'].map((name) => [name, g.read(name)]);
  g.clock.time += HOUR;
  const sam = await g.visitor('Sam', 'sports'),
    noor = await g.visitor('Noor', 'dining'),
    status = async (v) => (await v.call('GET', 'me')).status;
  for (const [name, text] of old) g.write(name, text);
  assert.deepEqual([await status(riley), await status(sam), await status(noor)], [200, 200, 200]);
  assert.deepEqual([(await sam.me()).ballot.use, (await noor.me()).ballot.number], ['sports', 3]);
  assert.deepEqual([g.rows('visitors').length, g.rows('ballots').length], [3, 3]);
  assert.match(g.warned.join(), /the newest 2 visitors were missing/);
  assert.match(g.warned.join(), /the newest 2 ballots were missing/);
  assert.doesNotMatch(g.warned.join(), /Sam|Noor|sports|dining/);
  without(g, 'ballots', noor.visitorId);
  without(g, 'visitors', noor.visitorId);
  assert.deepEqual([await status(noor), await status(sam)], [401, 200], 'twice means it');
  assert.equal((await g.call('GET', 'stats')).body.voterCount, 2);
});

test('an old copy does not undo what somebody has changed since, and the keeper’s "void" in it still counts', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music'),
    sam = await g.visitor('Sam', 'sports'),
    old = g.read('ballots');
  g.clock.time += HOUR;
  await riley.vote({ use: 'own', idea: 'A rink' });
  g.write('ballots', old.replace(/(sports.*),active,/, '$1,void,').replace(/(music.*),active,/, '$1,void,'));
  assert.deepEqual([(await riley.me()).ballot.idea, (await sam.me()).ballot.use], ['A rink', 'sports']);
  assert.deepEqual(
    g.rows('ballots').map((b) => [b.use, b.status]),
    [
      ['own', 'void'],
      ['sports', 'void'],
    ],
  );
  assert.equal((await g.call('GET', 'stats')).body.voterCount, 0);
});

// ---------------------------------------------------------------- what is deleted stays deleted

test('deletion really deletes, in every file, and gives nobody else the number', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music'),
    sam = await g.visitor('Sam', { use: 'own', idea: 'Zamboni races', why: 'Fun' });
  await sam.call('POST', 'links', { body: { shareId: riley.shareId } });
  for (const v of [riley, sam]) await v.call('POST', 'discoveries', { body: { eggId: 'gopher' } });
  assert.equal((await riley.me()).visitor.friendsVoted, 1);
  assert.equal((await sam.call('DELETE', 'me')).status, 204);
  for (const f of readdirSync(g.dataDir))
    for (const trace of ['Sam', 'Zamboni', sam.visitorId, sam.shareId]) assert.ok(!g.read(f).includes(trace), `${trace} in ${f}`);
  assert.deepEqual(code(await sam.call('GET', 'me')), [401, 'unauthorized']);
  assert.deepEqual(code(await g.call('POST', 'sessions', { body: { hatCheck: sam.hatCheck } })), [404, 'not-found']);
  assert.deepEqual(code(await g.call('GET', `globes/${sam.shareId}`)), [404, 'not-found']);
  const { visitor } = await riley.me();
  assert.deepEqual([visitor.friends, visitor.friendsVoted], [0, 0]);
  const { body } = await g.call('GET', 'stats');
  assert.deepEqual([body.visitorCount, body.voterCount], [1, 1]);
  assert.equal((await g.visitor('Noor', 'dining')).ballot.number, 3);
});

test('what visitors have deleted does not come back with an old copy, also not after a restart', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music'),
    sam = await g.visitor('Sam', { use: 'own', idea: 'Zamboni races' }),
    names = ['ballots', 'visitors', 'sessions'],
    old = names.map((name) => [name, g.read(name)]);
  await sam.call('DELETE', 'me');
  for (let h = g, i = 0; i < 2; i++) {
    for (const [name, text] of old) h.write(name, text);
    assert.equal((await as(h, riley)('GET', 'me')).status, 200);
    assert.equal((await as(h, sam)('GET', 'me')).status, 401);
    assert.equal((await h.call('POST', 'sessions', { body: { hatCheck: sam.hatCheck } })).status, 404);
    assert.deepEqual([h.rows('ballots').length, h.rows('visitors').length], [1, 1]);
    assert.match(h.warned.join(), /stay deleted/);
    assert.doesNotMatch(h.warned.join(), /Sam|Zamboni/);
    for (const trace of ['Sam', sam.visitorId, 'Zamboni'])
      for (const f of readdirSync(h.dataDir)) assert.ok(!h.read(f).includes(trace), `${trace} in ${f}`);
    if (!i) h = await restart(t, h);
  }
});

test('whoever leaves through another process does not come back as the newest row that went missing', async (t) => {
  const one = await startApp(t),
    two = await startApp(t, { dataDir: one.dataDir, clock: one.clock }),
    riley = await one.visitor('Riley', 'music'),
    sam = await one.visitor('Sam', 'sports');
  await sam.call('POST', 'discoveries', { body: { eggId: 'gopher' } });
  await sam.call('POST', 'links', { body: { shareId: riley.shareId } });
  assert.equal((await two.call('GET', 'stats')).body.voterCount, 2);
  assert.equal((await as(one, sam)('DELETE', 'me')).status, 204);
  assert.deepEqual((await two.call('GET', 'stats')).body.voterCount, 1);
  assert.equal((await as(two, sam)('GET', 'me')).status, 401);
  assert.equal((await as(two, riley)('GET', 'me')).body.visitor.friends, 0);
  for (const f of readdirSync(one.dataDir)) assert.ok(!one.read(f).includes(sam.visitorId), f);
  assert.deepEqual([...one.warned, ...two.warned], []);
});

test('what was put aside is searched when somebody leaves, and goes after a week', async (t) => {
  const g = await startApp(t);
  await g.visitor('Riley', 'music');
  const sam = await g.visitor('Sam', { use: 'own', idea: 'A "loud" zamboni' });
  g.edit('ballots', (s) => s.replace('first_name', 'number'));
  await g.visitor('Noor', 'dining');
  assert.equal(aside(g, 'ballots').length, 1);
  const kept = () => g.read(aside(g, 'ballots')[0]);
  assert.match(kept(), /zamboni/);
  await sam.call('DELETE', 'me');
  assert.doesNotMatch(kept(), /zamboni|Sam/);
  assert.match(kept(), /Riley,music/);
  g.clock.time += 6 * DAY;
  await g.call('GET', 'stats');
  assert.equal(aside(g, 'ballots').length, 1);
  g.clock.time += DAY;
  await g.call('GET', 'stats');
  assert.deepEqual(aside(g, 'ballots'), []);
});

// ---------------------------------------------------------------- crashes, crowds and full disks

test('a server that was killed while it wrote leaves no half copy behind, and its lock holds nobody up', async (t) => {
  const g = await startApp(t);
  await g.visitor('Riley', 'music');
  await g.stop();
  for (const name of ['ballots.csv.99999.tmp', 'visitors.csv.7.tmp']) g.write(name, g.read('ballots'));
  g.write('.lock', `${hostname()} ${2 ** 30} 1`);
  const start = performance.now(),
    again = await startApp(t, { dataDir: g.dataDir, clock: g.clock });
  await again.visitor('Sam', 'sports');
  assert.ok(performance.now() - start < 6000, 'a stale lock used to cost ten seconds');
  assert.deepEqual(
    readdirSync(g.dataDir).filter((f) => /tmp|lock/.test(f)),
    [],
  );
});

test('a folder that cannot be written is told politely, and nothing is remembered that is not on disk', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley'),
    { files } = g.app.store,
    write = files.write.bind(files);
  files.write = (changes, beside) =>
    Object.keys(changes).length ? Promise.reject(Object.assign(new Error('no space left'), { code: 'ENOSPC' })) : write(changes, beside);
  assert.deepEqual(code(await riley.vote('music')), [500, 'internal']);
  assert.match(g.warned.join(), /PUT failed: ENOSPC/);
  assert.doesNotMatch(g.warned.join(), /Riley|music/);
  assert.equal((await riley.me()).ballot, null);
  files.write = write;
  assert.equal((await riley.vote('music')).body.ballot.number, 1);
  assert.equal(g.rows('ballots').length, 1);
});

test('many at once: no ballot is lost, none is doubled, and no row is torn', async (t) => {
  const g = await startApp(t),
    people = await Promise.all(Array.from({ length: 12 }, (_, i) => g.visitor(`V${'abcdefghijkl'[i]}`))),
    jobs = people.flatMap((v, i) => [
      v.vote({ use: 'own', idea: `Idea ${i}, "with" a comma` }),
      v.vote({ use: 'own', idea: `Idea ${i}, "with" a comma` }),
      v.call('POST', 'discoveries', { body: { eggId: 'gopher' } }),
      v.call('POST', 'links', { body: { shareId: people[0].shareId } }),
      v.me(),
    ]);
  assert.ok((await Promise.all(jobs)).every((r) => !r.status || r.status < 300));
  assert.deepEqual(
    g
      .rows('ballots')
      .map((b) => Number(b.number))
      .sort((a, b) => a - b),
    Array.from({ length: 12 }, (_, i) => i + 1),
  );
  assert.equal(new Set(g.rows('ballots').map((b) => b.idea)).size, 12);
  assert.deepEqual([g.rows('visitors').length, g.rows('discoveries').length, g.rows('links').length], [12, 12, 11]);
});

test('nothing is lost over a restart, and a new folder explains itself once', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', { use: 'own', idea: 'A rink', why: 'Ice' }),
    me = await riley.me(),
    again = await restart(t, g);
  assert.deepEqual((await as(again, riley)('GET', 'me')).body, me);
  assert.match(again.read('README.txt'), /source of truth/);
  assert.deepEqual(
    readdirSync(g.dataDir).filter((f) => !existsSync(g.file(f))),
    [],
  );
  await again.stop();
  unlinkSync(again.file('README.txt'));
  const third = await startApp(t, { dataDir: g.dataDir, clock: g.clock });
  await third.call('GET', 'stats');
  assert.ok(!existsSync(third.file('README.txt')), 'who deletes it has read it');
});
