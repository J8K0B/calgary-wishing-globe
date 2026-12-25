// The API as the page uses it, and as strangers try it: routes, answers, refusals, headers.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { connect } from 'node:net';
import { test } from 'node:test';
import { screenWords } from '../shared/care.js';
import { CHANGEOVER, HOUR, code, rawRequest, startApp } from './helpers.js';

test('health says exactly ok and version, and the answer carries the time', async (t) => {
  const g = await startApp(t),
    r = await g.call('GET', 'health');
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body), ['ok', 'version']);
  assert.equal(r.body.ok, true);
  assert.match(r.body.version, /^\d+\.\d+\.\d+$/);
  assert.ok(Math.abs(Date.parse(r.headers.get('date')) - Date.now()) < 5000);
});

test('a visit from beginning to end', async (t) => {
  const g = await startApp(t),
    now = new Date(g.clock.now()).toISOString(),
    made = await g.call('POST', 'visitors', { body: { firstName: ' Riley ', tz: 'America/Halifax' } });
  assert.equal(made.status, 200);
  assert.deepEqual(Object.keys(made.body).sort(), ['hatCheck', 'shareId', 'token', 'visitorId']);
  assert.match(made.body.hatCheck, /^[a-z]+-[a-z]+-[a-z]+$/);
  const { token, visitorId, shareId } = made.body,
    my = (method, path, body) => g.call(method, path, { token, body });
  assert.deepEqual((await my('GET', 'me')).body, {
    visitor: { id: visitorId, firstName: 'Riley', since: now, shareId, stampCount: 0, friends: 0, friendsVoted: 0 },
    ballot: null,
    outcome: null,
    discoveries: [],
  });

  const cast = await my('PUT', 'ballot', { use: 'own', idea: '  A roller rink ', why: 'Because it is round.' });
  assert.equal(cast.status, 200);
  assert.deepEqual(cast.body, {
    ballot: { number: 1, use: 'own', idea: 'A roller rink', why: 'Because it is round.', flag: '', castAt: now, changedAt: now },
  });
  assert.equal(g.read('ballots').split('\n')[0], 'number,cast_at,changed_at,visitor_id,first_name,use,idea,why,status,flag');
  assert.deepEqual(g.rows('ballots'), [
    {
      number: '1',
      cast_at: now,
      changed_at: now,
      visitor_id: visitorId,
      first_name: 'Riley',
      use: 'own',
      idea: 'A roller rink',
      why: 'Because it is round.',
      status: 'active',
      flag: '',
    },
  ]);
  assert.equal((await my('PUT', 'ballot', { use: 'music' })).body.ballot.number, 1);
  assert.equal(g.rows('ballots').length, 1);
  assert.deepEqual([g.rows('ballots')[0].use, g.rows('ballots')[0].idea], ['music', '']);

  for (const eggId of ['gopher', 'gopher', 'magpie']) {
    const r = await my('POST', 'discoveries', { eggId });
    assert.deepEqual([r.status, r.body], [204, undefined]);
  }
  assert.deepEqual(
    (await my('GET', 'me')).body.discoveries.map((d) => d.eggId),
    ['gopher', 'magpie'],
  );
  for (const eggId of ['', 'x'.repeat(100), '<script>', null, 7])
    assert.deepEqual(code(await my('POST', 'discoveries', { eggId })), [400, 'invalid-egg']);

  assert.deepEqual((await g.call('GET', `globes/${shareId}`)).body, { firstName: 'Riley', since: now, stampCount: 2, voted: true });
  assert.deepEqual(code(await g.call('GET', 'globes/nothere')), [404, 'not-found']);
  assert.deepEqual((await g.call('GET', 'stats')).body, {
    voterCount: 1,
    visitorCount: 1,
    closesAt: '2027-01-01T06:00:00.000Z',
    closed: false,
    results: null,
    winner: null,
  });
  assert.deepEqual(code(await my('POST', 'letter', {})), [404, 'not-found'], 'no letter before New Year');
  g.clock.time = CHANGEOVER + HOUR;
  assert.equal((await my('GET', 'me')).body.outcome.readAt, null);
  assert.equal((await my('POST', 'letter', {})).status, 204);
  assert.equal((await my('GET', 'me')).body.outcome.readAt, new Date(g.clock.now()).toISOString());
  assert.equal((await my('DELETE', 'me')).status, 204);
  assert.deepEqual(code(await my('GET', 'me')), [401, 'unauthorized']);
  assert.deepEqual(
    g.warned.filter((w) => !/a name has been drawn/.test(w)),
    [],
  );
});

test('the hat check opens the globe again, and only the right one', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley'),
    r = await g.call('POST', 'sessions', { body: { hatCheck: riley.hatCheck.toUpperCase().replace(/-/g, ' ') } });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body).sort(), ['token', 'visitorId']);
  assert.equal(r.body.visitorId, riley.visitorId);
  assert.notEqual(r.body.token, riley.token);
  assert.equal((await g.call('GET', 'me', { token: r.body.token })).body.visitor.firstName, 'Riley');
  assert.equal((await riley.me()).visitor.firstName, 'Riley', 'the other device stays signed in');
  for (const hatCheck of ['adobe-adobe-adobe', '', undefined, 'three wrong words', 7, ['a']])
    assert.deepEqual(code(await g.call('POST', 'sessions', { body: { hatCheck } })), [404, 'not-found']);
});

test('names and ballots are checked, and say why in words that can be shown', async (t) => {
  const g = await startApp(t);
  for (const firstName of ['', 'a'.repeat(21), 'www.example.com', 'fuck', undefined, 5, ['Riley'], { a: 1 }])
    assert.deepEqual(code(await g.call('POST', 'visitors', { body: { firstName } })), [400, 'invalid-name'], String(firstName));
  assert.equal(g.rows('visitors').length, 0);
  const sam = await g.visitor('Sam', undefined, 'Mars/Olympus');
  assert.equal(g.rows('visitors')[0].tz, 'America/Edmonton', 'an unknown zone counts as Calgary’s');
  for (const [ballot, want] of [
    [{}, 'invalid-use'],
    [{ use: 'arena' }, 'invalid-use'],
    [{ use: '__proto__' }, 'invalid-use'],
    [{ use: 'own' }, 'invalid-idea'],
    [{ use: 'own', idea: 'x'.repeat(61) }, 'invalid-idea'],
    [{ use: 'music', why: 'x'.repeat(141) }, 'invalid-why'],
  ]) {
    const r = await sam.vote(ballot);
    assert.deepEqual(code(r), [400, want]);
    assert.match(r.body.error.message, /^[A-Z].{10,}[.?]$/);
  }
  assert.equal((await sam.vote({ use: 'music', why: '❄'.repeat(140), number: 7, status: 'void', flag: '', visitor_id: 'x' })).status, 200);
  assert.deepEqual([g.rows('ballots')[0].number, g.rows('ballots')[0].status], ['1', 'active'], 'what nobody asked for is left alone');
});

test('a ballot that sounds like trouble is counted like any other, and marked for its owner and the keeper only', async (t) => {
  const g = await startApp(t),
    noor = await g.visitor('Noor', { use: 'music', why: 'I want to die' }),
    mei = await g.visitor('Mei', { use: 'own', idea: 'I will kill my boss' });
  assert.deepEqual([noor.ballot.flag, mei.ballot.flag], ['care', 'threat']);
  assert.equal(screenWords('I want to die'), 'care');
  assert.deepEqual(
    g.rows('ballots').map((b) => [b.status, b.flag]),
    [
      ['active', 'care'],
      ['active', 'threat'],
    ],
  );
  assert.equal((await g.call('GET', 'stats')).body.voterCount, 2);
  assert.doesNotMatch((await rawRequest(`${g.base}globes/${noor.shareId}`)).text, /care|flag/);
  assert.equal((await noor.vote({ use: 'music', why: 'The sound' })).body.ballot.flag, '', 'better words take the mark away');
});

// ---------------------------------------------------------------- who may ask what

test('the files hold no secret in plain, and nobody learns what somebody else has voted for', async (t) => {
  const g = await startApp(t),
    ideas = ['A zucchini farm', 'Juggling lessons', 'A quilt museum'],
    people = [];
  for (const [i, idea] of ideas.entries()) people.push(await g.visitor(['Riley', 'Sam', 'Noor'][i], { use: 'own', idea, why: `${idea}!` }));
  for (const v of people) {
    await v.me();
    await v.call('POST', 'links', { body: { shareId: people[0].shareId } });
    for (const path of ['ballot', 'ballots', 'ballots/1', 'draws', 'claim', 'claims', `globes/${v.visitorId}`, `globes/${v.shareId}`])
      await v.call('GET', path);
  }
  for (const when of [CHANGEOVER - 1, CHANGEOVER + HOUR]) {
    g.clock.time = when;
    for (const path of ['stats', 'health', 'me', 'ballot', `globes/${people[0].shareId}`])
      for (const v of [{}, ...people]) await g.call('GET', path, { token: v.token });
  }
  for (const { token, text, path } of g.said)
    for (const [i, v] of people.entries()) if (token !== v.token) assert.ok(!text.includes(ideas[i]), `${path} gives away a ballot`);
  for (const f of readdirSync(g.dataDir))
    for (const v of people) for (const secret of [v.token, v.hatCheck]) assert.ok(!g.read(f).includes(secret), `a secret in ${f}`);
  assert.ok(!g.warned.some((w) => ideas.some((idea) => w.includes(idea))));
});

test('without a token, or with a wrong one, nothing', async (t) => {
  const g = await startApp(t),
    riley = await g.visitor('Riley', 'music');
  for (const [method, path] of [
    ['GET', 'me'],
    ['DELETE', 'me'],
    ['PUT', 'ballot'],
    ['POST', 'letter'],
    ['POST', 'claim'],
    ['POST', 'discoveries'],
    ['POST', 'links'],
  ])
    for (const token of [undefined, 'wrong', `${riley.token}x`, riley.visitorId])
      assert.deepEqual(
        code(await g.call(method, path, { token, body: method === 'GET' ? undefined : { use: 'sports' } })),
        [401, 'unauthorized'],
        `${method} ${path}`,
      );
  assert.equal((await riley.me()).ballot.use, 'music');
});

test('unknown paths and methods, broken bodies, long ones', async (t) => {
  const g = await startApp(t),
    post = (raw, headers) => g.call('POST', 'visitors', { raw, headers });
  for (const path of ['', 'nothing', 'me/more', 'globes', 'globes/', 'wishes', 'draw', '__proto__', 'constructor', 'globes/%E0%A4%A'])
    assert.deepEqual(code(await g.call('GET', path)), [404, 'not-found'], path);
  for (const [method, path, allow] of [
    ['PUT', 'me', 'GET, DELETE'],
    ['POST', 'ballot', 'PUT'],
    ['DELETE', 'ballot', 'PUT'],
    ['GET', 'claim', 'POST'],
    ['POST', 'stats', 'GET'],
  ]) {
    const r = await g.call(method, path);
    assert.deepEqual(code(r), [405, 'not-allowed'], path);
    assert.equal(r.headers.get('allow'), allow);
  }
  for (const raw of ['{', '[]', '"x"', 'null', '7']) assert.deepEqual(code(await post(raw)), [400, 'bad-request'], raw);
  assert.deepEqual(code(await post(JSON.stringify({ firstName: 'Riley', more: 'x'.repeat(16384) }))), [413, 'too-large']);
  assert.equal((await post(JSON.stringify({ firstName: 'Riley', more: 'x'.repeat(16000) }))).status, 200);
  assert.deepEqual(code(await post(JSON.stringify({ firstName: 'Riley', more: 'x'.repeat(200000) }))), [413, 'too-large']);
  assert.deepEqual(code(await g.call('GET', `globes/${'x'.repeat(2100)}`)), [414, 'too-long']);
  assert.equal((await post('{"firstName":"Riley"}', { 'content-type': 'text/plain' })).status, 200);
  const head = await rawRequest(`${g.base}health`, { method: 'HEAD' });
  assert.deepEqual([head.status, head.text], [200, '']);
  const { port } = new URL(g.base);
  await new Promise((done) => {
    const s = connect(port, '127.0.0.1', () => {
      s.write('POST /api/visitors HTTP/1.1\r\nHost: x\r\nContent-Length: 50\r\n\r\n{"first');
      setTimeout(() => {
        s.destroy();
        done();
      }, 30);
    });
  });
  assert.equal((await g.call('GET', 'health')).status, 200, 'a request that breaks off does no harm');
  assert.doesNotMatch(g.warned.join(), /Riley/);
});

test('the longest letter a winner may write fits through the door, in any script', async (t) => {
  const g = await startApp(t, { pick: () => 0 }),
    riley = await g.visitor('Riley', 'music');
  g.clock.time = CHANGEOVER;
  const { question } = (await riley.me()).outcome.claim,
    [a, b, c, d] = question.match(/\d+/g).map(Number),
    r = await riley.call('POST', 'claim', {
      body: {
        fullName: '愛'.repeat(80),
        contact: 'riley@example.org',
        inside: '👩‍👧'.repeat(120),
        plaque: '愛'.repeat(24),
        answer: String(a * b + c - d),
        shown: true,
      },
    });
  assert.equal(r.status, 200, JSON.stringify(r.body));
});

test('other sites are refused, programs without an origin are not', async (t) => {
  const g = await startApp(t),
    { host } = new URL(g.base),
    ask = async (headers, method = 'POST', path = 'visitors') =>
      await rawRequest(g.base + path, { method, headers, body: method === 'POST' ? '{"firstName":"Riley"}' : undefined });
  for (const headers of [
    { origin: 'https://evil.example' },
    { origin: 'null' },
    { origin: `http://${host}.evil.example` },
    { origin: `http://localhost:1` },
    { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' },
  ]) {
    const r = await ask(headers);
    assert.equal(r.status, 403, JSON.stringify(headers));
    assert.equal(JSON.parse(r.text).error.code, 'foreign-origin');
    assert.equal(r.headers['access-control-allow-origin'], undefined);
    assert.equal((await ask(headers, 'GET', 'stats')).status, 403);
  }
  for (const headers of [{}, { origin: `http://${host}`, 'sec-fetch-site': 'same-origin' }, { 'sec-fetch-site': 'none' }])
    assert.equal((await ask(headers)).status, 200, JSON.stringify(headers));
  assert.equal((await ask({ origin: 'https://globe.example', host: 'globe.example' })).status, 200, 'behind a proxy that keeps the host');
  assert.equal(
    (await ask({ origin: 'https://globe.example', 'sec-fetch-site': 'same-origin' })).status,
    200,
    'and behind one that does not',
  );
});

test('every answer carries the headers that keep it to itself', async (t) => {
  const g = await startApp(t);
  for (const path of ['health', 'stats', 'nothing', 'me']) {
    const { headers } = await g.call('GET', path);
    assert.equal(headers.get('cache-control'), 'no-store');
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
    assert.equal(headers.get('referrer-policy'), 'no-referrer');
    assert.match(headers.get('content-security-policy'), /^default-src 'none'/);
    assert.match(headers.get('content-type'), /^application\/json/);
    assert.equal(headers.get('cross-origin-resource-policy'), 'same-origin');
    assert.equal(headers.get('x-powered-by'), null);
    assert.equal(headers.get('set-cookie'), null);
  }
});
