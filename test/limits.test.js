// Limits: enough for people, a school class and an office, and too little for somebody who wants to fill the hat or guess a hat check.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { createLimits } from '../server/limits.js';
import { hashHatCheck } from '../server/secrets.js';
import { readSettings } from '../server/settings.js';
import { DAY, HOUR, code, startApp } from './helpers.js';

test('per address, per visitor, sign-ups and guessed hat checks, each with Retry-After', async (t) => {
  const g = await startApp(t, { limitScale: 0.05 }); // 30 requests, 4 arrivals, 3 wrong hat checks, 12 per visitor
  const many = [];
  for (let i = 0; i < 6; i++) many.push(await g.call('POST', 'visitors', { body: { firstName: 'Riley' } }));
  assert.deepEqual(
    many.map((r) => r.status),
    [200, 200, 200, 200, 429, 429],
  );
  assert.equal(many[4].body.error.code, 'rate-limited');
  assert.ok(Number(many[4].headers.get('retry-after')) >= 1);
  const wrong = [];
  for (let i = 0; i < 5; i++) wrong.push((await g.call('POST', 'sessions', { body: { hatCheck: 'adobe-adobe-adobe' } })).status);
  assert.deepEqual(wrong, [404, 404, 404, 429, 429]);
  const mine = [];
  for (let i = 0; i < 14; i++) mine.push((await g.call('GET', 'me', { token: many[0].body.token })).status);
  assert.equal(mine.filter((s) => s === 200).length, 12);
  assert.equal(mine.at(-1), 429);
  let last;
  for (let i = 0; i < 12; i++) last = await g.call('GET', 'health');
  assert.equal(last.status, 429, 'the address has had enough');
  assert.ok(!readdirSync(g.dataDir).some((f) => g.read(f).includes('127.0.0.1')), 'and no address is written down');
  assert.deepEqual(g.warned, []);
});

test('nobody fills the hat from one address: first ballots run dry, changes do not', async (t) => {
  const g = await startApp(t, { limitScale: 1, firstBallots: '3, 60' }),
    riley = await g.visitor('Riley', 'music');
  await g.visitor('Kofi', 'sports');
  await g.visitor('Kofi', 'sports');
  const fourth = await g.visitor('Kofi'),
    r = await fourth.vote('sports');
  assert.deepEqual(code(r), [429, 'rate-limited']);
  assert.equal(r.headers.get('retry-after'), '60');
  assert.match(r.body.error.message, /^So many ballots .* come back in 60 seconds\.$/);
  assert.equal((await fourth.me()).ballot, null);
  assert.equal((await fourth.vote({ use: 'sports', why: 'I want to die' })).status, 429, 'no words open the hat');
  assert.equal((await riley.vote('dining')).status, 200, 'only first ballots count');
  g.clock.time += 60e3;
  assert.equal((await fourth.vote('sports')).status, 200);
  assert.equal((await g.call('GET', 'stats')).body.voterCount, 4);
});

for (const [what, trustProxy] of [
  ['a proxy we know', 1],
  ['a proxy nobody has told us about', 0],
])
  test(`behind ${what} the hat is limited for each visitor’s own address`, async (t) => {
    const g = await startApp(t, { limitScale: 1, firstBallots: '1, 60', trustProxy }),
      vote = async (address, more = '') => {
        const v = await g.visitor('Kofi');
        return (await v.call('PUT', 'ballot', { body: { use: 'sports' }, headers: { 'x-forwarded-for': `${more}${address}` } })).status;
      };
    assert.deepEqual([await vote('203.0.113.7'), await vote('203.0.113.7'), await vote('203.0.113.8')], [200, 429, 200]);
    assert.equal(await vote('203.0.113.8', '198.51.100.1, '), 429, 'what a visitor puts in front of the list is not believed');
    assert.equal(await vote('203.0.113.8:51234'), 429, 'nor does a port make another address');
  });

test('behind a proxy every visitor has a limit of their own, if the proxy is trusted', async (t) => {
  const ask = async (g, address) => (await g.call('GET', 'health', { headers: { 'x-forwarded-for': address } })).status,
    two = ['203.0.113.7', '2001:db8:1:2::a'];
  const g = await startApp(t, { limitScale: 0.005, trustProxy: 1 });
  for (const a of two)
    assert.deepEqual([await ask(g, `9.9.9.9, ${a}`), await ask(g, a), await ask(g, a), await ask(g, a)], [200, 200, 200, 429], a); // three requests each
  assert.equal(await ask(g, '2001:db8:1:2:ffff::1'), 429, 'one household');
  assert.equal(await ask(g, '2001:db8:1:3::1'), 200);
  assert.deepEqual(g.warned, []);
  const naive = await startApp(t, { limitScale: 0.005 });
  assert.deepEqual(
    [await ask(naive, '1.1.1.1'), await ask(naive, '2.2.2.2'), await ask(naive, '3.3.3.3'), await ask(naive, '4.4.4.4')],
    [200, 200, 200, 429],
    'else anybody could invent addresses',
  );
  assert.equal(naive.warned.length, 1);
  assert.match(naive.warned[0], /TRUST_PROXY/);
  assert.doesNotMatch(naive.warned[0], /1\.1\.1\.1/);
});

test('the ordinary limits let a school class vote at once', async (t) => {
  const g = await startApp(t, { limitScale: 1 });
  assert.equal((await Promise.all(Array.from({ length: 30 }, () => g.visitor('Riley', 'music')))).length, 30);
  assert.equal((await g.call('GET', 'stats')).body.voterCount, 30);
});

test('a volley of guessed hat checks counts like one guess after the other, and the right words are free', async (t) => {
  const g = await startApp(t, { limitScale: 1, codes: '10, 60' }),
    riley = await g.visitor('Riley'),
    open = (hatCheck) => g.call('POST', 'sessions', { body: { hatCheck } });
  for (let i = 0; i < 12; i++) assert.equal((await open(riley.hatCheck)).status, 200);
  const volley = await Promise.all(Array.from({ length: 40 }, () => open('adobe-adobe-adobe'))),
    refused = volley.filter((r) => r.status === 429);
  assert.equal(volley.filter((r) => r.status === 404).length, 10);
  assert.equal(refused.length, 30);
  assert.ok(refused.every((r) => r.body.error.code === 'rate-limited' && Number(r.headers.get('retry-after')) >= 1));
});

test('two slow hashes at a time, and whoever signs up goes before whoever guesses', async () => {
  const order = [],
    guesses = Array.from({ length: 16 }, (_, i) => hashHatCheck('salt', 'adobe-adobe-adobe', 1024, () => order.push(i)));
  await hashHatCheck('salt', 'adobe-adobe-adobe', 1024);
  order.push('arrival');
  await Promise.all(guesses);
  assert.equal(order.length, 17);
  assert.ok(order.indexOf('arrival') < 12, order.join(' '));
});

test('sixty of anything at once are fine, and the keeper can set the limits', () => {
  let now = 0;
  const limits = createLimits({ now: () => now }),
    tries = (limit, n) => Array.from({ length: n }, () => limit.take('somebody')).filter((wait) => wait === 0).length;
  assert.deepEqual(Object.keys(limits), ['address', 'signups', 'codes', 'firstBallots', 'visitor']);
  for (const [name, limit] of Object.entries(limits)) assert.equal(tries(limit, 62), 62, name);
  assert.equal(tries(limits.firstBallots, 9), 2);
  now += HOUR;
  assert.equal(tries(limits.firstBallots, 99), 12, 'an hour later');
  now += DAY;
  assert.equal(tries(limits.firstBallots, 99), 64, 'never more than at the beginning');
  const own = createLimits({ rates: { signups: [3, 60], codes: null } });
  assert.equal(tries(own.signups, 9), 3);
  assert.equal(own.signups.take('somebody'), 60);
  assert.equal(tries(own.codes, 500), 500);
  own.signups.give('somebody');
  assert.equal(tries(own.signups, 9), 1);
  assert.deepEqual(readSettings({}, { LIMIT_SIGNUPS: '200,900', LIMIT_CODES: 'off', LIMIT_FIRST_BALLOTS: ' 5 / 2 ' }).limits, {
    signups: [200, 900],
    codes: null,
    firstBallots: [5, 2],
  });
  assert.deepEqual(readSettings({}, {}).limits, {});
  for (const wrong of ['many', '5', '0, 3', '-1, 2', '5, 0'])
    assert.throws(() => readSettings({}, { LIMIT_FIRST_BALLOTS: wrong }), /LIMIT_FIRST_BALLOTS is not a limit/, wrong);
});
