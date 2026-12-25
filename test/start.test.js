// npm start, and what the environment may tell it.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readInstant, readSettings } from '../server/settings.js';
import { CHANGEOVER, folder, rawRequest } from './helpers.js';

test('settings: defaults, and plain words when something cannot be read', () => {
  const s = readSettings({}, {});
  assert.deepEqual(
    [s.port, s.dataDir, s.changeover, s.helplineUrl, s.proxies, s.limitScale, s.sponsor, s.contact, s.rulesUrl],
    [3000, './data', CHANGEOVER, 'https://988.ca/', 0, 1, '', '', ''],
  );
  const own = readSettings(
    {},
    {
      CHANGEOVER_AT: '2027-01-01T06:00:00Z',
      PORT: '8080',
      DATA_DIR: '/data',
      TRUST_PROXY: 'true',
      SPONSOR_NAME: ' Riley\n and  friends ',
      SPONSOR_CONTACT: 'hello@globe.example',
      RULES_URL: 'https://globe.example/rules',
    },
  );
  assert.deepEqual(
    [own.changeover, own.port, own.dataDir, own.proxies, own.sponsor, own.contact, own.rulesUrl],
    [CHANGEOVER, 8080, '/data', 1, 'Riley and friends', 'hello@globe.example', 'https://globe.example/rules'],
  );
  for (const same of ['2027-01-01', '2027-01-01T00:00', '2027-01-01 00:00:00', '2027-01-01T00:00:00-0600', '2027-01-01T01:00-05:00'])
    assert.equal(readInstant(same), CHANGEOVER, `${same}: a time without a zone is Calgary’s`);
  for (const env of [
    { CHANGEOVER_AT: 'soon' },
    { CHANGEOVER_AT: '2027-13-01' },
    { PORT: 'x' },
    { PORT: '70000' },
    { HELPLINE_URL: 'javascript:alert(1)' },
    { HELPLINE_URL: 'nope' },
    { RULES_URL: 'javascript:alert(1)' },
  ])
    assert.throws(() => readSettings({}, env), new RegExp(Object.keys(env)[0]));
});

/** Runs the server as npm would, with nothing of this shell's own settings. */
function begin(t, dataDir, env = {}) {
  const p = spawn(process.execPath, [fileURLToPath(new URL('../server/index.js', import.meta.url))], {
    env: { PATH: process.env.PATH, DATA_DIR: dataDir, HOST: '127.0.0.1', PORT: '0', ...env },
  });
  p.out = '';
  for (const s of [p.stdout, p.stderr])
    s.on('data', (d) => {
      p.out += d;
    });
  p.ended = new Promise((r) => p.on('exit', r));
  t.after(() => p.kill('SIGKILL'));
  p.up = async () => {
    for (let i = 0; i < 1000 && p.exitCode === null; i++) {
      const port = /http:\/\/localhost:(\d+)/.exec(p.out)?.[1];
      if (port && /Ballots are kept/.test(p.out)) return port;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error(p.out);
  };
  // what it says comes line by line, and through two pipes
  p.says = async (words) => {
    for (let i = 0; i < 1000 && p.exitCode === null && !words.test(p.out); i++) await new Promise((r) => setTimeout(r, 20));
    assert.match(p.out, words);
  };
  return p;
}

test('npm start: page and API on one port, a clean end, and clear words when the port is taken', async (t) => {
  const dir = join(folder(t), 'data'),
    p = begin(t, dir),
    port = await p.up(),
    base = `http://127.0.0.1:${port}`;
  assert.match(p.out, /The vote closes on January 1, 2027 at 12:00 a\.m\. in Calgary \(2027-01-01T06:00:00\.000Z\)\./);
  await p.says(/Before the draw, please set SPONSOR_NAME, SPONSOR_CONTACT and RULES_URL\./);
  assert.deepEqual(Object.keys(JSON.parse((await rawRequest(`${base}/api/health`)).text)), ['ok', 'version']);
  assert.ok([200, 503].includes((await rawRequest(`${base}/`)).status));
  assert.equal((await rawRequest(`${base}/draw`)).status, 200);
  assert.equal((await rawRequest(`${base}/api`)).status, 404);
  const r = await rawRequest(`${base}/api/visitors`, { method: 'POST', body: '{"firstName":"Kofi","tz":"Africa/Accra"}' });
  assert.equal(r.status, 200);
  assert.match(readFileSync(join(dir, 'visitors.csv'), 'utf8'), /Kofi/);
  assert.equal((await rawRequest(`${base}/api/health`, { headers: { long: 'x'.repeat(20000) } })).status, 431, 'headers have a limit, too');
  const second = begin(t, dir, { PORT: port });
  assert.equal(await second.ended, 1);
  assert.match(second.out, /is taken/);
  p.kill('SIGTERM');
  assert.equal(await p.ended, 0);
  assert.doesNotMatch(p.out, /Kofi|127\.0\.0\.1/, 'nothing about visitors in the log');
});

test('npm start: who holds the draw is read from the environment, and the folder keeps its own end of the vote', async (t) => {
  const dir = join(folder(t), 'data'),
    said = { SPONSOR_NAME: 'Riley', SPONSOR_CONTACT: 'hello@globe.example', RULES_URL: 'https://globe.example/rules' },
    first = begin(t, dir, { ...said, CHANGEOVER_AT: '2090-01-01' });
  await first.up();
  assert.doesNotMatch(first.out, /please set/);
  first.kill('SIGTERM');
  await first.ended;
  const slip = begin(t, dir, { ...said, CHANGEOVER_AT: '2020-01-01' }), // a slip of the pen, or somebody who wants to see New Year now
    port = await slip.up();
  assert.match(slip.out, /The vote closes on January 1, 2090/);
  await slip.says(/A time that has passed does not end it early/);
  const { text } = await rawRequest(`http://127.0.0.1:${port}/draw`);
  assert.match(text, /closes at midnight in Calgary, as 2090 begins/);
  assert.equal(JSON.parse((await rawRequest(`http://127.0.0.1:${port}/api/stats`)).text).closed, false);
});

test('npm start: a wrong setting or a folder that is none ends it with a plain sentence', async (t) => {
  const wrong = begin(t, folder(t), { CHANGEOVER_AT: 'soon' });
  assert.equal(await wrong.ended, 1);
  assert.match(wrong.out, /^\[globe\] CHANGEOVER_AT is not a time: "soon"\. Write it like 2027-01-01T00:00:00-06:00\.\n$/);
  const file = join(folder(t), 'file');
  writeFileSync(file, '');
  const none = begin(t, file);
  assert.equal(await none.ended, 1);
  assert.match(none.out, /DATA_DIR cannot be used/);
  assert.doesNotMatch(none.out, /^\s+at /m, 'no stack');
  for (const inside of ['dist', 'dist/data']) {
    const path = fileURLToPath(new URL(`../${inside}`, import.meta.url)),
      open = begin(t, path);
    assert.equal(await open.ended, 1);
    assert.match(open.out, /DATA_DIR lies inside dist/, 'the winner’s address is not for everybody');
    assert.ok(!existsSync(join(path, 'salt.txt')), 'and nothing was written there');
  }
});
