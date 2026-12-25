// The keeper's tools, run as npm would run them, beside a globe that is open. And what the container and the bundler rely on.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { LIMITS } from '../shared/config.js';
import { useById } from '../shared/uses.js';
import { CATALOG } from '../src/eggs/catalog.js';
import { DAY, HOUR, folder, makeClock, startApp } from './helpers.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
/** Runs a tool: { ok, out, err }. The tools go by the clock of this machine, so the votes of these tests closed an hour ago, or will close tomorrow. */
const run = (tool, dataDir, closesAt, ...args) =>
  new Promise((done) => {
    execFile(
      process.execPath,
      [join(ROOT, 'server/tools', `${tool}.js`), ...args],
      { env: { PATH: process.env.PATH, DATA_DIR: dataDir, CHANGEOVER_AT: new Date(closesAt).toISOString() } },
      (e, out, err) => done({ ok: !e, out, err }),
    );
  });
const NOW = Date.now(),
  OVER = NOW - HOUR,
  OPEN = NOW + DAY;
/** A globe in which Riley, Sam and Noor have voted, for an instant at which the vote closes. */
async function voted(t, closesAt, options) {
  const clock = makeClock(closesAt - 2 * DAY),
    g = await startApp(t, { clock, changeoverAt: closesAt, pick: () => 0, ...options }),
    people = [
      await g.visitor('Riley', { use: 'own', idea: 'A zucchini farm', why: 'Soup' }),
      await g.visitor('Sam', 'music'),
      await g.visitor('Noor', 'music'),
    ];
  clock.time = NOW;
  return { ...g, clock, people };
}

test('seed:demo fills a folder with made-up voters, prints eight hat checks, and changes nothing the second time', async (t) => {
  const g = await startApp(t, { clock: makeClock(NOW), changeoverAt: OPEN, hatCost: 16384 }),
    first = await run('seed-demo', g.dataDir, OPEN);
  assert.equal(first.ok, true, first.err);
  const codes = Object.fromEntries([...first.out.matchAll(/^(\w+) +([a-z]+-[a-z]+-[a-z]+) /gm)].map((m) => [m[1], m[2]]));
  assert.deepEqual(Object.keys(codes), ['Riley', 'Sam', 'Noor', 'Mei', 'Kofi', 'Ana', 'Dev', 'Joss']);
  assert.match(first.out, /149 made-up people are new .* 149 have voted\./);
  const { body } = await g.call('POST', 'sessions', { body: { hatCheck: codes.Sam } });
  assert.equal(
    (await g.call('GET', 'me', { token: body.token })).body.ballot.idea,
    'A roller rink with a disco ball',
    'the open globe knows them',
  );
  assert.equal((await g.call('GET', 'stats')).body.voterCount, 149);
  const files = ['visitors', 'ballots', 'protocol'],
    before = files.map((f) => g.read(f)),
    again = await run('seed-demo', g.dataDir, OPEN);
  assert.deepEqual(
    files.map((f) => g.read(f)),
    before,
  );
  for (const code of Object.values(codes)) assert.ok(again.out.includes(code), 'the same words');
  assert.match(again.out, /Everybody was already there/);
  assert.deepEqual(g.warned, []);
  assert.ok(!readdirSync(g.dataDir).some((f) => /tmp|lock/.test(f)));
});

test('seed:demo keeps away from a folder in which somebody real has voted', async (t) => {
  const g = await voted(t, OPEN),
    before = readdirSync(g.dataDir).map((f) => [f, g.read(f)]),
    r = await run('seed-demo', g.dataDir, OPEN);
  assert.equal(r.ok, false);
  assert.match(r.err, /Real visitors are in .*DATA_DIR=\.\/data\/demo npm run seed:demo/s);
  assert.deepEqual(
    readdirSync(g.dataDir).map((f) => [f, g.read(f)]),
    before,
  );
});

test('tally: until the vote has closed nothing but the number, then every count, and never a name', async (t) => {
  const open = await voted(t, OPEN),
    before = await run('tally', open.dataDir, OPEN);
  assert.match(
    before.out,
    /^The vote closes on .* in Calgary\. 3 people have voted\.\nWhat they have voted for is told when the vote has closed\.\n$/,
  );
  const over = await voted(t, OVER);
  over.edit('ballots', (s) => s.replace(/(,Noor,music,.*),active,/, '$1,void,'));
  const after = await run('tally', over.dataDir, OVER);
  assert.match(after.out, /^The vote closed on .* 2 people have voted\.\n1 more ballot does not count/);
  assert.ok(after.out.includes(`\n  1  ${useById.music.title}\n`), after.out);
  assert.doesNotMatch(after.out, /Riley|Sam|Noor|zucchini/);
  const crowd = await startApp(t, { clock: makeClock(NOW - HOUR), changeoverAt: OPEN });
  for (let i = 0; i < 12; i++) await crowd.visitor('Kofi', 'sports');
  assert.match(
    (await run('tally', crowd.dataDir, OPEN)).out,
    /The busiest ten minutes brought 12 ballots/,
    'a machine at work can be seen, but not for what',
  );
});

test('draw --look and --redraw, beside an open globe', async (t) => {
  const early = await voted(t, OPEN);
  assert.match((await run('draw', early.dataDir, OPEN, '--look')).out, /3 ballots are in the hat, and nobody has been drawn\.\n$/);
  assert.deepEqual([(await run('draw', early.dataDir, OPEN, '--redraw', 'why not')).ok, early.read('draws')], [false, '']);

  const g = await voted(t, OVER),
    [riley, sam] = g.people;
  assert.match(
    (await run('draw', g.dataDir, OVER, '--look')).out,
    /Nobody has been drawn yet\. The globe does that by itself as soon as it runs\.\n$/,
    'a tool never holds the first draw',
  );
  assert.equal(g.read('draws'), '');
  const { question } = (await riley.me()).outcome.claim,
    [a, b, c, d] = question.match(/\d+/g).map(Number);
  const look = async () => (await run('draw', g.dataDir, OVER, '--look')).out;
  assert.match(
    await look(),
    /One of 3 ballots was drawn on .*: number 1, Riley\.\nRiley has not answered yet, and has not opened the letter\. Until .* there is time/,
  );
  await riley.call('POST', 'claim', {
    body: { fullName: 'Quentina Example', contact: 'q@example.org', inside: 'Soup', answer: String(a * b + c - d), shown: false },
  });
  const answered = await look();
  assert.match(
    answered,
    /Riley has answered\. .* are in claims\.csv\. Delete the row once the prize has gone out\.\nThe others may not hear the first name\./,
  );
  assert.doesNotMatch(answered, /Quentina|q@example/, 'a terminal has a history');

  const before = g.read('draws');
  for (const args of [[], ['--redraw'], ['--redraw', ''], ['--redraw', '  '], ['--nonsense'], ['--redraw', 'did not answer']]) {
    const r = await run('draw', g.dataDir, OVER, ...args);
    assert.equal(r.ok, false, args.join(' '));
    assert.equal(g.read('draws'), before, args.join(' '));
  }
  const next = await run('draw', g.dataDir, OVER, '--redraw', 'cast two ballots', '--anyway');
  assert.equal(next.ok, true, next.err);
  const [, winner] = g.rows('draws'),
    name = winner.first_name;
  assert.ok(['Sam', 'Noor'].includes(name), 'whoever has given it up is not in the hat again');
  assert.match(next.out, new RegExp(`The prize has gone back into the hat\\. One of 2 ballots was drawn: number [23], ${name}\\.`));
  assert.match(g.read('protocol'), /passed,.*cast two ballots/);
  assert.equal((await riley.me()).outcome.you, 'voted', 'and the open globe knows at once');
  assert.equal((await g.people.find((p) => p.firstName === name).me()).outcome.you, 'won');
  assert.deepEqual(g.rows('claims'), [], 'what the first winner has sent is gone');
  assert.match(await look(), /Before that the prize was passed on once\. protocol\.csv says why\./);
  assert.equal((await sam.me()).outcome.drawn, true);
  assert.doesNotMatch(g.warned.join('\n'), /Riley|Sam|Noor|Quentina/);
});

test('erase: first whom it is about, then everything about them, beside an open globe', async (t) => {
  const g = await voted(t, OPEN),
    [riley, sam] = g.people;
  const shown = await run('erase', g.dataDir, OPEN, '1');
  assert.match(
    shown.out,
    /^Riley first came on .*, and has ballot number 1\.\nTo delete everything about Riley, for good: npm run erase -- 1 --yes\n$/,
  );
  assert.equal((await riley.me()).ballot.number, 1, 'nothing has happened yet');
  assert.match((await run('erase', g.dataDir, OPEN, '1', '--yes')).out, /^Riley is gone from every file\.\n$/);
  assert.equal((await g.call('GET', 'me', { token: riley.token })).status, 401);
  assert.equal((await sam.me()).ballot.number, 2);
  for (const f of readdirSync(g.dataDir))
    for (const trace of ['Riley', 'zucchini', riley.visitorId, riley.shareId]) assert.ok(!g.read(f).includes(trace), `${trace} in ${f}`);
  assert.match((await run('erase', g.dataDir, OPEN, sam.visitorId)).out, /^Sam first came on/, 'an id will do as well');
  for (const args of [['1'], ['99', '--yes'], ['v_nobody'], [], ['Sam'], ['2', '3']])
    assert.equal((await run('erase', g.dataDir, OPEN, ...args)).ok, false, args.join(' '));
  assert.equal((await g.call('GET', 'stats')).body.voterCount, 2);
  assert.deepEqual(g.warned, []);

  const over = await voted(t, OVER);
  assert.equal((await over.people[0].me()).outcome.you, 'won');
  assert.match(
    (await run('erase', over.dataDir, OVER, '1')).out,
    /Riley is the one who was drawn\. The prize would go back into the hat\./,
  );
  assert.match(
    (await run('erase', over.dataDir, OVER, '1', '--yes')).out,
    /The prize is back in the hat, and the globe draws another name\./,
  );
  assert.equal((await over.people[1].me()).outcome.you, 'won', 'which it does at the next visit');
  assert.equal(over.rows('draws').filter((d) => d.status !== 'passed').length, 1);
});

test('the tools stop with a plain word where there is no folder, or a file has to be mended', async (t) => {
  const nowhere = join(folder(t), 'nowhere');
  for (const [tool, ...args] of [['draw', '--look'], ['tally'], ['erase', '1']]) {
    const r = await run(tool, nowhere, OPEN, ...args);
    assert.deepEqual([r.ok, r.out], [false, '']);
    assert.match(r.err, /^There is no folder .*nowhere\. Say where the globe keeps its files: DATA_DIR=\/path\/to\/data\n$/);
  }
  assert.equal(existsSync(nowhere), false);
  const g = await voted(t, OPEN);
  await g.stop();
  writeFileSync(g.file('ballots'), 'oops');
  for (const [tool, ...args] of [['draw', '--look'], ['tally'], ['erase', '1', '--yes'], ['seed-demo']]) {
    const r = await run(tool, g.dataDir, OPEN, ...args);
    assert.equal(r.ok, false);
    assert.match(r.err, /ballots\.csv cannot be read.*\nA file has to be mended first\.\n$/, tool);
  }
  assert.equal(g.read('ballots'), 'oops');
});

test('whoever only looks changes nothing, not even the rights or the dates of a file', async (t) => {
  const g = await voted(t, OVER);
  await g.stop();
  const { statSync } = await import('node:fs'),
    state = () => readdirSync(g.dataDir).map((f) => [f, statSync(g.file(f)).mtimeMs, statSync(g.file(f)).mode, g.read(f)]),
    before = state();
  for (const [tool, ...args] of [['draw', '--look'], ['tally'], ['erase', '1']])
    assert.equal((await run(tool, g.dataDir, OVER, ...args)).ok, true);
  assert.deepEqual(state(), before);
});

// ---------------------------------------------------------------- the container

const text = (f) => readFileSync(join(ROOT, f), 'utf8'),
  sources = (dir) =>
    readdirSync(join(ROOT, dir), { recursive: true })
      .map((n) => join(dir, n).replaceAll('\\', '/'))
      .filter((n) => /\.js$/.test(n) && !/\.test\.js$/.test(n));

test('the container image is given every file that the build and the server need', () => {
  const lines = text('.dockerignore')
    .split('\n')
    .filter((l) => l && !l.startsWith('#'));
  /** Docker's rules, as far as this file uses them: the last line that fits decides, a folder takes its contents along, and * stays within one folder. */
  const shut = (path) =>
    lines.reduce(
      (out, l) =>
        new RegExp(
          `^${l
            .replace(/^!/, '')
            .split('*')
            .map((q) => q.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
            .join('[^/]*')}(/|$)`,
        ).test(path)
          ? !l.startsWith('!')
          : out,
      false,
    );
  const read = [...text('vite.config.js').matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1]);
  for (const f of [
    'package.json',
    'package-lock.json',
    'index.html',
    'vite.config.js',
    'src/main.js',
    'server/index.js',
    'shared/ledger.js',
    ...read,
  ])
    assert.ok(!shut(f), `${f} is shut out by .dockerignore`);
  for (const f of [
    'data/ballots.csv',
    'data/demo/claims.csv',
    '.env.local',
    'node_modules/three/package.json',
    'tools/shot.mjs',
    'test/api.test.js',
    '.git/HEAD',
    'docs/KEEPING.md',
  ])
    assert.ok(shut(f), `${f} would get into the image`);
});

test('the server runs on nothing but Node and what the image holds: server/ and shared/', () => {
  const held = [...text('Dockerfile').matchAll(/^COPY --from=build \/app\/(\S+) /gm)].map((m) => m[1]);
  assert.deepEqual(held.sort(), ['dist', 'package.json', 'server', 'shared']);
  for (const f of [...sources('server'), ...sources('shared')])
    for (const [, from] of text(f).matchAll(/(?:^import\s[^'"]*|^} from |\bimport\(|\bnew URL\()\s*['"]([^'"]+)['"]/gm)) {
      if (from.startsWith('node:')) {
        assert.ok(!f.startsWith('shared/'), `${f} runs in the browser as well, and has no ${from}`);
        continue;
      }
      assert.match(from, /^\.\.?\//, `${f} needs the package ${from}`);
      const [top] = relative(ROOT, join(ROOT, dirname(f), from)).split(/[\\/]/);
      assert.ok(held.includes(top) && (top !== 'server' || f.startsWith('server/')), `${f} takes ${from}`);
    }
});

// ---------------------------------------------------------------- the page and its rules

test('nobody is said to have more stamps than there are secrets', () => {
  assert.equal(LIMITS.stamps, CATALOG.length);
  assert.ok(CATALOG.every(({ id }) => id.length <= LIMITS.egg));
});

test('what the bundler finds by its letters stands on one line', () => {
  // Vite looks for import.meta.glob( and new URL('…', import.meta.url) in the text. Broken over two lines they stay as they are, and fail in the browser only.
  const files = sources('src');
  assert.ok(files.length > 200);
  for (const n of files) {
    assert.doesNotMatch(text(n), /import\.meta\s*\n/, n);
    assert.doesNotMatch(text(n), /new URL\(\s*\n/, n);
  }
});
