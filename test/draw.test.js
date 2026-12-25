// The draw as the server holds it: by itself, sealed until the year turns, and once, whatever happens to the files, the settings or the machine.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { readCsv } from '../server/csv.js';
import { readSalt } from '../server/secrets.js';
import { Store } from '../server/store.js';
import { skillTest } from '../shared/ledger.js';
import { USES } from '../shared/uses.js';
import { CHANGEOVER, DAY, HOUR, code, folder, makeClock, rawRequest, startApp } from './helpers.js';

const first = () => 0,
  LETTER = { fullName: 'Quentina Example', contact: 'quentina@example.org', inside: 'A zucchini on skates', plaque: 'Q' };
const restart = async (t, g, options) => {
  await g.stop();
  return startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: first, ...options });
};
const as = (g, v) => ({
  call: (method, path, body) => g.call(method, path, { token: v.token, body }),
  me: async () => (await g.call('GET', 'me', { token: v.token })).body,
});
const drawn = (g) => g.rows('draws').map((d) => `${d.first_name} ${d.status}`),
  told = (g) => g.rows('protocol').map((l) => l.what);
/** Riley, Sam and Noor have voted, in this order. */
async function three(t, options) {
  const g = await startApp(t, { pick: first, ...options });
  return { ...g, riley: await g.visitor('Riley', 'music'), sam: await g.visitor('Sam', 'sports'), noor: await g.visitor('Noor', 'music') };
}
const rest = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- held by itself, and once

test('the globe draws by itself when the vote closes, although nobody comes by', async (t) => {
  const before = await three(t);
  await before.stop();
  const ahead = CHANGEOVER - 2500 - Date.now(),
    g = await startApp(t, { dataDir: before.dataDir, now: () => Date.now() + ahead, pick: first });
  await g.call('GET', 'stats');
  assert.equal(g.read('draws'), '');
  for (let i = 0; i < 500 && !g.read('draws'); i++) await rest(30);
  assert.deepEqual(drawn(g), ['Riley drawn']);
  assert.ok(Date.parse(g.rows('draws')[0].drawn_at) >= CHANGEOVER);
  assert.equal(g.warned.filter((w) => /a name has been drawn/.test(w)).length, 1);
  assert.doesNotMatch(g.warned.join(), /Riley/, 'and the log does not say whose');
});

test('three letters after the draw, and the same ones after a restart', async (t) => {
  const g = await three(t),
    ana = await g.visitor('Ana');
  g.clock.time = CHANGEOVER - 1;
  assert.equal((await g.riley.me()).outcome, null);
  g.clock.time = CHANGEOVER;
  for (const [v, you] of [
    [g.riley, 'won'],
    [g.sam, 'voted'],
    [ana, 'missed'],
  ])
    assert.equal((await v.me()).outcome.you, you);
  const before = g.read('draws');
  g.clock.time += 40 * DAY;
  const again = await restart(t, g, { pick: (n) => n - 1 });
  assert.equal((await as(again, g.riley).me()).outcome.you, 'won');
  assert.equal(again.read('draws'), before);
  assert.deepEqual(told(again), ['opened', 'drawn']);
});

test('the protocol says what was done and names nobody', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER;
  await g.call('GET', 'stats');
  const [opened, line] = g.rows('protocol'),
    [draw] = g.rows('draws');
  assert.deepEqual([opened.what, opened.closes_at], ['opened', new Date(CHANGEOVER).toISOString()]);
  assert.deepEqual([line.draw_id, line.number, line.voters, line.closes_at], [draw.id, '1', '3', new Date(CHANGEOVER).toISOString()]);
  assert.match(line.id_hash, /^[\w-]{22}$/);
  for (const trace of ['Riley', g.riley.visitorId, g.riley.shareId, 'music']) assert.ok(!g.read('protocol').includes(trace), trace);
});

test('a power cut in the middle of the draw: whoever was drawn stays drawn', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER;
  await g.call('GET', 'stats');
  await g.stop();
  unlinkSync(g.file('draws')); // the protocol is written first, and then the light went out
  const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: (n) => n - 1 });
  assert.equal((await as(again, g.riley).me()).outcome.you, 'won');
  assert.equal((await as(again, g.noor).me()).outcome.you, 'voted');
  assert.deepEqual(drawn(again), ['Riley drawn']);
  assert.deepEqual(told(again), ['opened', 'drawn']);
});

test('a power cut in the middle of the line about the draw: nobody has heard of it yet, so another draw is held', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER;
  await g.call('GET', 'stats');
  await g.stop();
  const whole = g.read('protocol').trimEnd(),
    line = whole.split('\n').at(-1);
  for (const [cut, name] of [
    [line.indexOf('d_') + 7, 'Noor'],
    [line.indexOf(',1,') + 1, 'Noor'], // the number of the ballot is not to be trusted either
    [line.indexOf(',1,') + 2, 'Noor'],
    [line.indexOf(',1,') + 9, 'Riley'],
  ]) {
    g.write('protocol', whole.slice(0, whole.length - line.length + cut));
    unlinkSync(g.file('draws'));
    const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: (n) => n - 1 }),
      won = [];
    for (const v of [g.riley, g.sam, g.noor]) if ((await as(again, v).me()).outcome.you === 'won') won.push(v.firstName);
    assert.deepEqual([won, drawn(again)], [[name], [`${name} drawn`]], line.slice(0, cut));
    await again.stop();
  }
});

test('a full disk at midnight: nothing is drawn that is not written down, and the globe tries again', async (t) => {
  const g = await three(t),
    { files } = g.app.store,
    write = files.write.bind(files);
  g.clock.time = CHANGEOVER;
  files.write = (changes, beside) =>
    Object.keys(changes).length ? Promise.reject(Object.assign(new Error('no space left'), { code: 'ENOSPC' })) : write(changes, beside);
  for (let i = 0; i < 3; i++) assert.deepEqual([(await g.riley.me()).outcome.you, (await g.riley.me()).outcome.drawn], ['voted', false]);
  assert.equal(g.warned.filter((w) => /ENOSPC/.test(w)).length, 1, 'said once');
  files.write = write;
  assert.equal((await g.riley.me()).outcome.you, 'won');
  assert.deepEqual(told(g), ['opened', 'drawn']);
});

test('two servers on one folder hold one draw between them, and count what either has heard', async (t) => {
  const clock = makeClock(),
    one = await startApp(t, { clock, pick: first }),
    two = await startApp(t, { clock, pick: (n) => n - 1, dataDir: one.dataDir }),
    people = await Promise.all(
      ['Riley', 'Sam', 'Noor', 'Mei', 'Kofi', 'Ana'].map((name, i) => [one, two][i % 2].visitor(name, USES[i].id)),
    );
  assert.equal(new Set(one.rows('ballots').map((b) => b.number)).size, 6);
  clock.time = CHANGEOVER;
  const seen = await Promise.all(people.flatMap((v) => [as(one, v).me(), as(two, v).me()]));
  assert.equal(new Set(seen.filter((me) => me.outcome.you === 'won').map((me) => me.visitor.id)).size, 1);
  assert.ok(seen.every((me) => me.outcome.drawn && me.outcome.voters === 6));
  assert.equal(one.rows('draws').length, 1);
  assert.deepEqual(told(one), ['opened', 'drawn']);
  assert.deepEqual(
    [one.warned, two.warned].flat().filter((w) => !/a name has been drawn/.test(w)),
    [],
  );
});

test('a folder that another server opens at the same moment is opened all the same', async (t) => {
  const dataDir = folder(t),
    make = () =>
      new Store({ dataDir, now: () => makeClock().now(), changeover: () => CHANGEOVER, warn: (w) => warned.push(w), hatCost: 256 }),
    warned = [],
    one = make(),
    two = make(),
    write = one.files.write.bind(one.files);
  t.after(() => Promise.all([one.close(), two.close()]));
  let turns = 0;
  one.files.write = async (...what) => {
    if (!turns++) await two.open(); // the other one is quicker by a hair
    return write(...what);
  };
  await one.open();
  assert.equal(one.salt, two.salt);
  assert.deepEqual(
    readCsv(readFileSync(join(dataDir, 'protocol.csv'), 'utf8')).rows.map((l) => l.what),
    ['opened'],
  );
  assert.deepEqual(warned, []);
});

test('a salt that another server is about to write is waited for, and one that stays empty is made anew', async (t) => {
  const dir = folder(t),
    path = join(dir, 'salt.txt'),
    theirs = 's'.repeat(43);
  writeFileSync(path, '');
  setTimeout(() => writeFileSync(path, `${theirs}\n`), 40);
  assert.equal(await readSalt(dir), theirs);
  writeFileSync(path, '');
  const made = await readSalt(dir);
  assert.ok(made.length >= 32 && made !== theirs);
  assert.equal(await readSalt(dir), made);
  assert.equal(await readSalt(folder(t), false), '');
});

test('three servers start at once after a crash at midnight, find the lock of the one that died, and hold one draw', async (t) => {
  const g = await three(t);
  await g.stop();
  g.clock.time = CHANGEOVER + 1000;
  g.write('.lock', `${hostname()} ${2 ** 30} 1`);
  const all = await Promise.all([first, () => 1, (n) => n - 1].map((pick) => startApp(t, { dataDir: g.dataDir, clock: g.clock, pick }))),
    seen = await Promise.all(all.flatMap((app) => [g.riley, g.sam, g.noor].map((v) => as(app, v).me())));
  assert.equal(new Set(seen.filter((me) => me.outcome.you === 'won').map((me) => me.visitor.id)).size, 1);
  assert.equal(g.rows('draws').length, 1);
  assert.deepEqual(told(g), ['opened', 'drawn']);
  assert.deepEqual(
    readdirSync(g.dataDir).filter((f) => f.startsWith('.lock')),
    [],
  );
});

test('once one server has drawn, nobody votes on another whose clock is slow', async (t) => {
  const one = await startApp(t, { pick: first }),
    slow = makeClock(CHANGEOVER - 1000),
    two = await startApp(t, { clock: slow, dataDir: one.dataDir, pick: first }),
    riley = await one.visitor('Riley', 'music'),
    sam = await two.visitor('Sam');
  one.clock.time = CHANGEOVER;
  assert.equal((await riley.me()).outcome.you, 'won');
  assert.deepEqual(code(await sam.vote('sports')), [409, 'closed']);
  assert.deepEqual(code(await as(two, riley).call('PUT', 'ballot', { use: 'sports' })), [409, 'closed']);
  assert.equal(one.rows('ballots').length, 1);
});

test('a ballot that came in time counts, although it had to wait in line past midnight', async (t) => {
  const g = await startApp(t, { pick: (n) => n - 1 }),
    riley = await g.visitor('Riley', 'music'),
    sam = await g.visitor('Sam'),
    { store } = g.app,
    { files } = store,
    changed = files.changed.bind(files);
  g.clock.time = CHANGEOVER - 1;
  let open;
  const door = new Promise((r) => {
    open = r;
  });
  files.changed = () => door.then(changed); // somebody holds up the line
  const late = store.run((l) => l.stats()),
    vote = store.run((l) => l.cast(sam.visitorId, { use: 'sports' }));
  await rest(20);
  g.clock.time = CHANGEOVER + 5;
  const after = store.run((l) => l.cast(riley.visitorId, { use: 'sports' })).catch((e) => e.code);
  open();
  assert.equal((await late).closed, false);
  assert.equal((await vote).number, 2);
  assert.equal(await after, 'closed');
  assert.deepEqual([g.rows('draws')[0].voters, drawn(g)], ['2', ['Sam drawn']]);
});

// ---------------------------------------------------------------- the time of closing

test('a time that has already passed does not open the hat, and a time still to come moves the closing', async (t) => {
  const g = await three(t),
    closed = async (h) => {
      const { body } = await h.call('GET', 'stats');
      return [body.closed, body.results, body.closesAt];
    };
  // somebody tries out New Year on the real folder
  const tried = await restart(t, g, { changeoverAt: '2026-01-01' });
  assert.deepEqual(await closed(tried), [false, null, new Date(CHANGEOVER).toISOString()]);
  assert.equal(tried.read('draws'), '');
  assert.match(tried.warned.join(), /CHANGEOVER_AT is 2026-01-01T06:00:00\.000Z, but the vote in this folder closes at 2027-01-01T06/);
  assert.equal((await as(tried, g.sam).call('PUT', 'ballot', { use: 'music' })).status, 200);
  // the organizer closes earlier, on purpose
  const sooner = new Date(tried.clock.time + HOUR).toISOString(),
    moved = await restart(t, tried, { changeoverAt: sooner });
  assert.deepEqual(await closed(moved), [false, null, sooner]);
  assert.match(moved.warned.join(), /was to close at 2027-01-01T06:00:00\.000Z\. Now it closes at/);
  assert.deepEqual(told(moved), ['opened', 'moved']);
  g.clock.time += HOUR;
  assert.equal((await closed(moved))[0], true);
  assert.deepEqual(drawn(moved), ['Riley drawn']);
  // and once a name is drawn, nothing opens the vote again
  const late = await restart(t, moved, { changeoverAt: CHANGEOVER });
  assert.deepEqual((await closed(late))[2], sooner);
  assert.equal((await closed(late))[0], true);
  assert.match(late.warned.join(), /closed at .*, and a name has been drawn\. It stays closed/);
  assert.deepEqual(code(await as(late, g.sam).call('PUT', 'ballot', { use: 'music' })), [409, 'closed']);
  assert.deepEqual(told(late), ['opened', 'moved', 'drawn']);
});

test('a server that slept through midnight draws as soon as it wakes, among those who had voted by then', async (t) => {
  const g = await three(t);
  await g.stop();
  g.clock.time = CHANGEOVER + 3 * DAY;
  const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: first });
  for (let i = 0; i < 700 && !drawn(again).length; i++) await rest(20);
  assert.deepEqual(drawn(again), ['Riley drawn'], 'although nobody has come by yet');
  assert.deepEqual(code(await as(again, g.sam).call('PUT', 'ballot', { use: 'music' })), [409, 'closed']);
  assert.equal(again.rows('draws')[0].voters, '3');
});

// ---------------------------------------------------------------- hands in the files

test('nobody types a winner into draws.csv before the vote has closed, and nobody closes it that way', async (t) => {
  const g = await three(t),
    row = `id,drawn_at,voters,visitor_id,first_name,status,shown\nd_zzzzzzzzzzzzzzzz,2026-12-24T00:00:00.000Z,3,${g.noor.visitorId},Noor,drawn,\n`;
  g.write('draws', row);
  const { body } = await g.call('GET', 'stats');
  assert.deepEqual([body.closed, body.results], [false, null]);
  assert.equal((await g.noor.me()).outcome, null);
  assert.equal((await g.sam.vote('music')).status, 200);
  assert.deepEqual(drawn(g), []);
  assert.match(g.warned.join(), /draws\.csv had a row for a draw that this globe has not held/);
  g.write('draws', row);
  const again = await restart(t, g);
  assert.equal((await as(again, g.sam).call('PUT', 'ballot', { use: 'sports' })).status, 200, 'nor while the globe is off');
  g.clock.time = CHANGEOVER;
  await again.call('GET', 'stats');
  assert.deepEqual(drawn(again), ['Riley drawn']);
});

for (const off of [false, true])
  test(`whatever is done to draws.csv ${off ? 'while the globe is off' : 'under its eyes'}, the one who was drawn stays drawn`, async (t) => {
    let g = await three(t);
    const { riley, sam } = g;
    g.clock.time = CHANGEOVER;
    await g.call('GET', 'stats');
    const good = g.read('draws'),
      [head] = good.split('\n'),
      other = `d_zzzzzzzzzzzzzzzz,2027-01-02T00:00:00.000Z,3,${sam.visitorId},Sam,drawn,`;
    for (const [what, text] of [
      ['gone', null],
      ['emptied', `${head}\n`],
      ['passed on by hand', good.replace(',drawn,', ',passed,')],
      ['another name', good.replace(riley.visitorId, sam.visitorId).replace('Riley', 'Sam')],
      ['another name, and the first one passed on', `${good.replace(',drawn,', ',passed,')}${other}\n`],
      ['a second row', `${good}${other}\n`],
      ['the same draw twice', `${good}${good.split('\n')[1].replace(riley.visitorId, sam.visitorId)}\n`],
      ['nobody', good.replace(riley.visitorId, '').replace('Riley', '')],
      ['somebody unknown', good.replace(riley.visitorId, 'v_zzzzzzzzzzzzzzzz')],
    ]) {
      if (off) await g.stop();
      if (text === null) unlinkSync(g.file('draws'));
      else g.write('draws', text);
      if (off) g = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: (n) => n - 1 });
      assert.equal((await as(g, riley).me()).outcome.you, 'won', what);
      assert.equal((await as(g, sam).me()).outcome.you, 'voted', what);
      assert.deepEqual([g.rows('draws').length, drawn(g)], [1, ['Riley drawn']], what);
      assert.deepEqual(told(g), ['opened', 'drawn'], what);
      assert.doesNotMatch(g.warned.join(), /Riley|Sam/);
    }
  });

test('lines that are taken out of the protocol come back, and a lost protocol is written anew from draws.csv', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER;
  await g.call('GET', 'stats');
  const good = g.read('protocol');
  for (const text of [good.split('\n').slice(0, 2).join('\n'), 'at,what,draw_id\n', 'oops']) {
    g.write('protocol', text);
    assert.equal((await g.riley.me()).outcome.you, 'won');
    if (text !== 'oops') assert.deepEqual(told(g), ['opened', 'drawn']);
  }
  await g.stop();
  unlinkSync(g.file('protocol'));
  const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: (n) => n - 1 });
  assert.equal((await as(again, g.riley).me()).outcome.you, 'won');
  assert.deepEqual(
    again.rows('protocol').map((l) => [l.what, l.why]),
    [['drawn', 'found in draws.csv']],
  );
});

test('a lost protocol does not open a vote again that has ended, whatever the settings say', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER;
  await g.call('GET', 'stats');
  await g.stop();
  unlinkSync(g.file('protocol'));
  const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: first, changeoverAt: '2028-01-01' });
  assert.equal((await again.call('GET', 'stats')).body.closed, true);
  assert.deepEqual(code(await as(again, g.sam).call('PUT', 'ballot', { use: 'music' })), [409, 'closed']);
  assert.deepEqual(told(again), ['drawn']);
});

test('times in the protocol survive a spreadsheet', async (t) => {
  const g = await three(t);
  await g.stop();
  g.edit('protocol', (s) =>
    s.replace(/2027-01-01T06:00:00\.000Z/, '46388.25').replace(/2026-12-22T\d\d:\d\d:\d\d\.\d+Z/, '12/22/2026 6:00'),
  );
  const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: first, changeoverAt: '2026-06-01' });
  assert.equal((await again.call('GET', 'stats')).body.closesAt, new Date(CHANGEOVER).toISOString());
});

// ---------------------------------------------------------------- sealed

test('two globes that differ only in what people voted for cannot be told apart before New Year', async (t) => {
  const said = [];
  for (const uses of [
    ['music', 'music', 'music'],
    ['own', 'barbecue', 'sports'],
  ]) {
    const g = await startApp(t, { limitScale: 1 }),
      seen = [];
    for (const [i, name] of ['Riley', 'Sam', 'Noor'].entries()) await g.visitor(name, { use: uses[i], idea: 'A rink' });
    const ids = new Map(
      g.rows('visitors').flatMap((v) => [
        [v.id, v.first_name],
        [v.share_id, `share of ${v.first_name}`],
      ]),
    );
    const joss = await g.visitor('Joss');
    await joss.call('POST', 'links', { body: { shareId: g.rows('visitors')[0].share_id } });
    ids.set(joss.visitorId, 'Joss').set(joss.shareId, 'share of Joss');
    g.clock.time = CHANGEOVER - 1;
    for (const [path, token] of [['stats'], ['health'], ['me', joss.token], ...g.rows('visitors').map((v) => [`globes/${v.share_id}`])]) {
      const r = await rawRequest(g.base + path, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      delete r.headers.date;
      let text = JSON.stringify([r.status, r.headers, r.text]);
      for (const [id, name] of ids) text = text.replaceAll(id, name);
      seen.push(text);
    }
    seen.push(g.warned.join());
    said.push(seen);
  }
  assert.deepEqual(said[0], said[1]);
});

test('what the winner sends lies in a file of its own that only the keeper can read, and is told to nobody', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER + HOUR;
  const { claim } = (await g.riley.me()).outcome,
    send = (v, more) => v.call('POST', 'claim', { body: { ...LETTER, answer: String(skillTest(g.rows('draws')[0].id).answer), ...more } });
  assert.equal(claim.question, skillTest(g.rows('draws')[0].id).question);
  assert.deepEqual(code(await send(g.sam)), [403, 'not-yours']);
  assert.deepEqual(code(await g.call('POST', 'claim', { body: LETTER })), [401, 'unauthorized']);
  assert.deepEqual(code(await send(g.riley, { answer: '1' })), [400, 'wrong-answer']);
  const r = await send(g.riley, { shown: true });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.outcome.you, r.body.outcome.claim.inside, r.body.outcome.claim.plaque], ['won', LETTER.inside, 'Q']);
  assert.equal(statSync(g.file('claims')).mode & 0o777, 0o600);
  assert.equal(g.rows('claims')[0].full_name, 'Quentina Example');
  const { body } = await g.call('GET', 'stats');
  assert.deepEqual(body.winner, { firstName: 'Riley' });
  for (const path of ['me', 'stats', `globes/${g.riley.shareId}`, 'claim', 'claims', 'claims.csv'])
    for (const v of [g.riley, g.sam, {}]) await g.call('GET', path, { token: v.token });
  await rest(5);
  for (const { text, path, method } of g.said) assert.doesNotMatch(text, /Quentina|quentina/, `${method} ${path}`);
  for (const { text, token } of g.said) if (token !== g.riley.token) assert.doesNotMatch(text, /zucchini/);
  assert.doesNotMatch(g.warned.join(), /uentina|zucchini|Riley/);
  for (const f of readdirSync(g.dataDir)) if (f !== 'claims.csv') assert.doesNotMatch(g.read(f), /uentina|zucchini/, f);
  // a spreadsheet saves it with the rights of any other file
  const { chmodSync } = await import('node:fs');
  g.edit('claims', (s) => s.replace('skates', 'ice skates'));
  chmodSync(g.file('claims'), 0o644);
  assert.match((await g.riley.me()).outcome.claim.inside, /ice skates/);
  assert.equal(statSync(g.file('claims')).mode & 0o777, 0o600);
});

test('the disk is full while the winner answers: nothing says that the answer has come if it has not', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER + HOUR;
  await g.call('GET', 'stats');
  const body = { ...LETTER, answer: String(skillTest(g.rows('draws')[0].id).answer), shown: true },
    send = () => g.riley.call('POST', 'claim', { body }),
    full = (name) => `${g.file(name)}.${process.pid}.tmp`; // where the new file is written first. With a folder in its place it cannot be
  mkdirSync(full('claims'));
  assert.equal((await send()).status, 500);
  rmdirSync(full('claims'));
  assert.equal((await g.riley.me()).outcome.claim.sentAt, null, 'so the winner is asked again');
  assert.deepEqual(drawn(g), ['Riley drawn']);
  // and if it is the other file that does not go through
  mkdirSync(full('draws'));
  assert.equal((await send()).status, 500);
  rmdirSync(full('draws'));
  assert.equal(g.rows('claims')[0].full_name, LETTER.fullName);
  const again = await restart(t, g),
    { claim } = (await as(again, g.riley).me()).outcome;
  assert.deepEqual([!!claim.sentAt, claim.inside, claim.shown], [true, LETTER.inside, true]);
  assert.deepEqual([drawn(again), again.rows('draws')[0].shown], [['Riley claimed'], 'yes'], 'which is put right');
});

test('the keeper deletes the row in claims.csv once the prize has gone out, and the winner still knows that it was sent', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER + HOUR;
  await g.call('GET', 'stats');
  const answer = String(skillTest(g.rows('draws')[0].id).answer);
  await g.riley.call('POST', 'claim', { body: { ...LETTER, answer } });
  g.edit('claims', (s) => `${s.split('\n')[0]}\n`);
  const again = await restart(t, g),
    { claim } = (await as(again, g.riley).me()).outcome;
  assert.deepEqual([!!claim.sentAt, claim.inside], [true, '']);
  assert.equal(again.rows('claims').length, 0, 'the row does not come back');
});

// ---------------------------------------------------------------- when a winner leaves

test('a winner who deletes everything passes the prize on at once, and no old copy brings them back', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER + HOUR;
  await g.call('GET', 'stats');
  await g.riley.call('POST', 'claim', { body: { ...LETTER, answer: String(skillTest(g.rows('draws')[0].id).answer) } });
  const old = ['visitors', 'ballots', 'draws', 'claims', 'sessions'].map((name) => [name, g.read(name)]);
  assert.equal((await g.riley.call('DELETE', 'me')).status, 204);
  for (let i = 0; i < 1000 && drawn(g).length < 2; i++) await rest(10);
  assert.deepEqual(drawn(g), [' passed', 'Sam drawn'], 'nobody had to come by');
  assert.equal((await g.sam.me()).outcome.you, 'won');
  assert.equal((await g.riley.call('GET', 'me')).status, 401);
  for (const [name, text] of old) g.write(name, text);
  assert.equal((await g.sam.me()).outcome.you, 'won');
  assert.equal((await g.riley.call('GET', 'me')).status, 401);
  assert.deepEqual(drawn(g), [' passed', 'Sam drawn']);
  const again = await restart(t, g);
  assert.equal((await as(again, g.sam).me()).outcome.you, 'won');
  for (const f of readdirSync(g.dataDir))
    for (const trace of ['Riley', g.riley.visitorId, 'uentina', 'zucchini']) assert.ok(!g.read(f).includes(trace), `${trace} in ${f}`);
  assert.deepEqual(told(again), ['opened', 'drawn', 'passed', 'drawn']);
});

test('the light goes out while a winner deletes everything: the prize is passed on all the same', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER + HOUR;
  await g.call('GET', 'stats');
  const old = ['protocol', 'visitors', 'ballots', 'draws', 'sessions'].map((name) => [name, g.read(name)]);
  assert.equal((await g.riley.call('DELETE', 'me')).status, 204);
  await g.stop();
  for (const [name, text] of old) g.write(name, text); // erased.csv was written first, and nothing after it
  const again = await startApp(t, { dataDir: g.dataDir, clock: g.clock, pick: first });
  assert.equal((await as(again, g.sam).me()).outcome.you, 'won');
  assert.deepEqual(drawn(again), [' passed', 'Sam drawn']);
  assert.deepEqual(told(again), ['opened', 'drawn', 'passed', 'drawn']);
  assert.doesNotMatch(again.warned.join(), /was edited/);
});

test('the last one in the hat deletes everything: then there is no winner, and the globe does not run in circles', async (t) => {
  const g = await startApp(t, { pick: first }),
    riley = await g.visitor('Riley', 'music');
  g.clock.time = CHANGEOVER;
  assert.equal((await riley.me()).outcome.you, 'won');
  let runs = 0;
  const { store } = g.app,
    run = store.run.bind(store);
  store.run = (work) => {
    runs++;
    return run(work);
  };
  assert.equal((await riley.call('DELETE', 'me')).status, 204);
  await rest(60);
  assert.ok(runs <= 3, `${runs} runs`);
  assert.equal((await g.call('GET', 'stats')).body.winner, null);
  assert.deepEqual(drawn(g), [' passed']);
});

test('an old copy of claims.csv does not bring back what a former winner has sent', async (t) => {
  const g = await three(t);
  g.clock.time = CHANGEOVER + HOUR;
  await g.call('GET', 'stats');
  await g.riley.call('POST', 'claim', { body: { ...LETTER, answer: String(skillTest(g.rows('draws')[0].id).answer) } });
  const old = g.read('claims');
  assert.equal((await g.app.store.redraw('has two ballots')).after.first_name, 'Sam');
  assert.equal(g.rows('claims').length, 0);
  assert.deepEqual(drawn(g), ['Riley passed', 'Sam drawn']);
  g.write('claims', old);
  assert.equal((await g.riley.me()).outcome.you, 'voted');
  assert.equal(g.rows('claims').length, 0);
  assert.equal(g.rows('protocol').find((l) => l.what === 'passed').why, 'has two ballots');
});

// ---------------------------------------------------------------- a folder to play with

test('a folder with made-up voters follows the settings back and forth, and says what it is', async (t) => {
  const dataDir = folder(t),
    g = await startApp(t, { dataDir, pick: first });
  await g.app.store.playground();
  const riley = await g.visitor('Riley', 'music'),
    past = await restart(t, g, { changeoverAt: '2026-01-01' });
  assert.equal((await as(past, riley).me()).outcome.you, 'won');
  assert.match(past.warned.join(), /made-up voters/);
  const back = await restart(t, past);
  assert.equal((await as(back, riley).me()).outcome, null);
  assert.equal((await as(back, riley).call('PUT', 'ballot', { use: 'sports' })).status, 200);
  assert.ok(existsSync(back.file('draws')));
});
