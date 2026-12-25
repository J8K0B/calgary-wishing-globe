// The rules of the vote and of the draw, without a server: shared/ledger.js.
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { test } from 'node:test';
import { LIMITS } from '../shared/config.js';
import { Ledger, readTime, skillTest } from '../shared/ledger.js';
import { USES } from '../shared/uses.js';
import { CHANGEOVER, DAY, HOUR, makeClock, makeLedger, tablesOf } from './helpers.js';

/** The code of what a call refuses with. */
const refusal = (work) => {
  try {
    work();
    return 'no refusal';
  } catch (e) {
    return e.code ?? e;
  }
};
const first = () => 0;
const answerOf = (draw) => String(skillTest(draw.id).answer);
const LETTER = { fullName: 'Riley Example', contact: 'riley@example.org', inside: 'The Dome with a rink on the roof', plaque: 'Riley' };

// ---------------------------------------------------------------- one ballot each

test('one ballot each: changing it changes neither its number nor the day it was cast', () => {
  const { ledger, clock, people } = makeLedger(),
    [riley, sam] = people('Riley', 'Sam'),
    cast = ledger.cast(riley.id, { use: 'music', why: 'The sound in there' });
  assert.deepEqual(cast, {
    number: 1,
    use: 'music',
    idea: '',
    why: 'The sound in there',
    flag: '',
    castAt: new Date(clock.now()).toISOString(),
    changedAt: new Date(clock.now()).toISOString(),
  });
  assert.equal(ledger.cast(sam.id, { use: 'sports' }).number, 2);
  clock.time += HOUR;
  const changed = ledger.cast(riley.id, { use: 'own', idea: 'A roller rink' });
  assert.deepEqual([changed.number, changed.use, changed.idea, changed.why], [1, 'own', 'A roller rink', '']);
  assert.equal(changed.castAt, cast.castAt);
  assert.equal(changed.changedAt, new Date(clock.now()).toISOString());
  clock.time += HOUR;
  assert.equal(ledger.cast(riley.id, { use: 'own', idea: 'A roller rink' }).changedAt, changed.changedAt, 'the same again changes nothing');
  assert.equal(ledger.stats().voterCount, 2);
  assert.equal(ledger.ballots.rows.size, 2);
});

test('what goes on a ballot is checked, and an idea stands only beside "something else"', () => {
  const { ledger, people } = makeLedger(),
    [riley] = people('Riley'),
    cast = (ballot) => refusal(() => ledger.cast(riley.id, ballot));
  for (const use of ['', 'arena', 'Music', '__proto__', 'constructor', undefined, null, 7, ['music'], { id: 'music' }])
    assert.equal(cast({ use }), 'invalid-use', String(use));
  assert.equal(cast({ use: 'own' }), 'invalid-idea');
  assert.equal(cast({ use: 'own', idea: ' \u200b ' }), 'invalid-idea');
  assert.equal(cast({ use: 'own', idea: 'x'.repeat(LIMITS.idea + 1) }), 'invalid-idea');
  assert.equal(cast({ use: 'own', idea: { length: 3 } }), 'invalid-idea');
  assert.equal(cast({ use: 'music', why: 'x'.repeat(LIMITS.why + 1) }), 'invalid-why');
  assert.equal(ledger.ballots.rows.size, 0, 'a ballot that is refused is not half cast');
  assert.equal(ledger.cast(riley.id, { use: 'music', idea: 'A roller rink' }).idea, '');
  assert.equal(
    ledger.cast(riley.id, { use: 'own', idea: 'A\x1b[2J \x9b2Jrink\x85' }).idea,
    'A[2J 2Jrink',
    'nothing that could steer a terminal',
  );
  assert.equal(ledger.cast(riley.id, { use: 'music', why: '  two\r\nlines \n' }).why, 'two lines', 'one line, whatever was pasted');
  assert.equal(ledger.cast(riley.id, { use: 'music', why: ['a', 'b'] }).why, '');
  assert.equal(
    ledger.cast(riley.id, { use: 'own', idea: '😀'.repeat(LIMITS.idea) }).idea.length,
    LIMITS.idea * 2,
    'counted as a reader counts',
  );
});

test('a flag never costs a vote, whatever it says', () => {
  const { ledger, clock, people } = makeLedger(),
    [riley, sam] = people('Riley', 'Sam');
  assert.equal(ledger.cast(riley.id, { use: 'music', why: 'I want to die' }).flag, 'care');
  assert.equal(ledger.cast(sam.id, { use: 'own', idea: 'I will kill my boss' }).flag, 'threat');
  assert.equal(ledger.stats().voterCount, 2);
  clock.time = CHANGEOVER;
  assert.equal(ledger.settle((n) => n - 1).voters, '2');
  assert.equal(ledger.winner.visitor_id, sam.id, 'and it can win');
});

// ---------------------------------------------------------------- closing

test('the vote closes to the millisecond, for a first ballot and for a change', () => {
  const { ledger, clock, people } = makeLedger(),
    [riley, sam] = people('Riley', 'Sam');
  clock.time = CHANGEOVER - 1;
  assert.equal(ledger.closed, false);
  assert.equal(ledger.cast(riley.id, { use: 'music' }).number, 1);
  assert.equal(ledger.settle(first), null, 'and the hat stays shut until then');
  assert.equal(ledger.me(riley.id).outcome, null);
  clock.time = CHANGEOVER;
  assert.equal(ledger.closed, true);
  assert.equal(
    refusal(() => ledger.cast(riley.id, { use: 'sports' })),
    'closed',
  );
  assert.equal(
    refusal(() => ledger.cast(sam.id, { use: 'sports' })),
    'closed',
  );
  assert.equal(
    refusal(() => ledger.cast(sam.id, { use: 'nonsense' })),
    'closed',
    'before anything else is said',
  );
  assert.equal(ledger.me(riley.id).ballot.use, 'music');
  assert.equal(ledger.stats().voterCount, 1);
});

test('until the year turns nothing tells how the vote stands, and afterwards everything does', () => {
  const { ledger, clock, people } = makeLedger(),
    [riley, sam, noor, mei] = people('Riley', 'Sam', 'Noor', 'Mei');
  for (const [v, use] of [
    [riley, 'music'],
    [sam, 'music'],
    [noor, 'community'],
  ])
    ledger.cast(v.id, { use });
  clock.time = CHANGEOVER - 1;
  assert.deepEqual(ledger.stats(), {
    voterCount: 3,
    visitorCount: 4,
    closesAt: new Date(CHANGEOVER).toISOString(),
    closed: false,
    results: null,
    winner: null,
  });
  for (const said of [ledger.stats(), ledger.globe(sam.share_id), ledger.me(mei.id)])
    assert.doesNotMatch(JSON.stringify(said), new RegExp(USES.map((u) => `"${u.id}"`).join('|')));
  assert.deepEqual(ledger.globe(sam.share_id), { firstName: 'Sam', since: sam.created_at, brandCount: 0, voted: true });
  clock.time = CHANGEOVER;
  const { results, closed } = ledger.stats();
  assert.equal(closed, true);
  assert.deepEqual(
    results.map((r) => r.use),
    USES.map((u) => u.id),
    'in the order of the ballot, not of the count',
  );
  assert.deepEqual(Object.fromEntries(results.filter((r) => r.votes).map((r) => [r.use, r.votes])), { music: 2, community: 1 });
  assert.deepEqual(ledger.me(mei.id).outcome.results, results);
});

// ---------------------------------------------------------------- the draw

test('every ballot in the hat can be drawn, each with the same chance, and nobody else', () => {
  const { ledger, clock, people } = makeLedger(),
    voters = people('Riley', 'Sam', 'Noor', 'Mei', 'Kofi', 'Ana', 'Dev');
  people('Joss'); // has not voted
  for (const [i, v] of voters.entries()) ledger.cast(v.id, { use: USES[i % 3].id, why: i === 3 ? 'I want to die' : '' });
  clock.time = CHANGEOVER;
  const tables = tablesOf(ledger, ['visitors', 'ballots']),
    drawn = [];
  // whatever pick() says, it is asked once for a number below 7, and each of the seven belongs to one voter
  for (let i = 0; i < voters.length; i++) {
    const { ledger: l } = makeLedger({ clock }),
      asked = [];
    l.load(tables);
    const draw = l.settle((n) => {
      asked.push(n);
      return i;
    });
    assert.deepEqual(asked, [voters.length]);
    assert.equal(draw.voters, '7');
    drawn.push(draw.visitor_id);
  }
  assert.deepEqual(drawn.sort(), voters.map((v) => v.id).sort());
});

test('the numbers of the server are spread evenly', () => {
  // 7000 draws from a hat of seven. Chi square with 6 degrees of freedom is above 60 once in 2 × 10^10 runs: this test does not fail by chance.
  const { ledger, clock, people } = makeLedger(),
    voters = people('Riley', 'Sam', 'Noor', 'Mei', 'Kofi', 'Ana', 'Dev'),
    times = new Map(voters.map((v) => [v.id, 0]));
  for (const v of voters) ledger.cast(v.id, { use: 'music' });
  clock.time = CHANGEOVER;
  for (let i = 0; i < 7000; i++) {
    ledger.load({ draws: [] });
    const { visitor_id: id } = ledger.settle(randomInt);
    times.set(id, times.get(id) + 1);
  }
  const chi = [...times.values()].reduce((sum, n) => sum + (n - 1000) ** 2 / 1000, 0);
  assert.ok(chi < 60, `${[...times.values()]}: ${chi}`);
});

test('the draw is held once: asking again changes nothing, and nor does a restart', () => {
  const { ledger, clock, people } = makeLedger(),
    voters = people('Riley', 'Sam', 'Noor');
  for (const v of voters) ledger.cast(v.id, { use: 'music' });
  clock.time = CHANGEOVER;
  const { id } = ledger.settle(first);
  assert.equal(
    ledger.settle(() => 2),
    null,
  );
  const { ledger: again } = makeLedger({ clock });
  again.load(tablesOf(ledger, ['visitors', 'ballots', 'draws']));
  assert.equal(
    again.settle(() => 2),
    null,
  );
  assert.deepEqual([again.winner.id, again.winner.visitor_id], [id, voters[0].id]);
});

test('an empty hat has no winner, and a ballot of nobody is counted but cannot win', () => {
  const { ledger, clock } = makeLedger({ clock: makeClock(CHANGEOVER) });
  assert.equal(ledger.settle(first), null);
  ledger.load({ ballots: [{ number: '4', visitor_id: '', use: 'music', status: 'active' }] });
  assert.equal(ledger.stats().voterCount, 1);
  assert.equal(ledger.settle(first), null);
  assert.equal(clock.time, CHANGEOVER);
});

test('three letters: won, voted and missed, and the others hear a name only if the winner agrees', () => {
  const { ledger, clock, people } = makeLedger(),
    [riley, sam, noor] = people('Riley', 'Sam', 'Noor');
  for (const v of [riley, sam]) ledger.cast(v.id, { use: 'music' });
  clock.time = CHANGEOVER + HOUR;
  const draw = ledger.settle(first),
    outcome = (v) => ledger.me(v.id).outcome;
  assert.deepEqual([outcome(riley).you, outcome(sam).you, outcome(noor).you], ['won', 'voted', 'missed']);
  assert.deepEqual([outcome(sam).drawn, outcome(sam).voters, outcome(sam).at], [true, 2, draw.drawn_at]);
  assert.deepEqual(outcome(riley).claim, { question: skillTest(draw.id).question, sentAt: null, inside: '', plaque: '', shown: false });
  assert.deepEqual([outcome(sam).claim, outcome(sam).winner, ledger.stats().winner], [null, null, null]);
  assert.doesNotMatch(JSON.stringify([ledger.me(sam.id), ledger.stats()]), /Riley/);
  ledger.claim(riley.id, { ...LETTER, answer: answerOf(draw), shown: true });
  assert.deepEqual([outcome(sam).winner, ledger.stats().winner], [{ firstName: 'Riley' }, { firstName: 'Riley' }]);
  ledger.claim(riley.id, { ...LETTER, answer: answerOf(draw), shown: false });
  assert.deepEqual([outcome(sam).winner, ledger.stats().winner], [null, null], 'and may think better of it');
});

test('a letter is read once, and not before it is there', () => {
  const { ledger, clock, people } = makeLedger(),
    [riley] = people('Riley');
  assert.equal(
    refusal(() => ledger.letterRead(riley.id)),
    'not-found',
  );
  clock.time = CHANGEOVER + HOUR;
  ledger.letterRead(riley.id);
  const { readAt } = ledger.me(riley.id).outcome;
  assert.equal(readAt, new Date(clock.time).toISOString());
  clock.time += DAY;
  ledger.letterRead(riley.id);
  assert.equal(ledger.me(riley.id).outcome.readAt, readAt);
});

// ---------------------------------------------------------------- the winner's answer

function won() {
  const all = makeLedger(),
    [riley, sam, noor] = all.people('Riley', 'Sam', 'Noor');
  for (const v of [riley, sam, noor]) all.ledger.cast(v.id, { use: 'music' });
  all.clock.time = CHANGEOVER + HOUR;
  const draw = all.ledger.settle(first);
  return { ...all, riley, sam, noor, draw, claim: (more) => all.ledger.claim(riley.id, { ...LETTER, answer: answerOf(draw), ...more }) };
}

test('only the one who was drawn can claim the globe, with the right sum and a way to be reached', () => {
  const { ledger, clock, sam, riley, draw, claim } = won();
  assert.equal(
    refusal(() => ledger.claim(sam.id, { ...LETTER, answer: answerOf(draw) })),
    'not-yours',
  );
  assert.equal(
    refusal(() => claim({ fullName: ' ' })),
    'invalid-full-name',
  );
  assert.equal(
    refusal(() => claim({ fullName: ['Riley'] })),
    'invalid-full-name',
  );
  assert.equal(
    refusal(() => claim({ fullName: 'x'.repeat(LIMITS.fullName + 1) })),
    'invalid-full-name',
  );
  for (const contact of ['', 'riley', 'riley@home', '12345', 'call me', { toString: 'x' }])
    assert.equal(
      refusal(() => claim({ contact })),
      'invalid-contact',
      String(contact.length),
    );
  assert.equal(
    refusal(() => claim({ inside: 'x'.repeat(LIMITS.inside + 1) })),
    'invalid-inside',
  );
  assert.equal(
    refusal(() => claim({ plaque: 'x'.repeat(LIMITS.plaque + 1) })),
    'invalid-plaque',
  );
  const right = answerOf(draw);
  for (const answer of [
    '',
    ' ',
    undefined,
    null,
    true,
    [right],
    { valueOf: () => right },
    `${right}.0`,
    `0x${Number(right).toString(16)}`,
    `+${right}`,
    '1e1',
    Number(right) + 1,
  ])
    assert.equal(
      refusal(() => claim({ answer })),
      'wrong-answer',
      JSON.stringify(answer),
    );
  assert.equal(ledger.claims.rows.size, 0);
  assert.equal(ledger.winner.status, 'drawn');
  const out = claim({ contact: '+1 403 555 0123', answer: ` ${right} `, shown: 'yes' });
  assert.deepEqual(out.claim, {
    question: skillTest(draw.id).question,
    sentAt: new Date(clock.time).toISOString(),
    inside: LETTER.inside,
    plaque: 'Riley',
    shown: false,
  });
  assert.equal(ledger.winner.status, 'claimed');
  assert.doesNotMatch(
    JSON.stringify([out, ledger.me(riley.id), ledger.me(sam.id), ledger.stats()]),
    /403 555|Example/,
    'name and address are never told, not even to the winner',
  );
});

test('a claim can be sent again to put something right, and an empty plaque gets the first name', () => {
  const { ledger, claim } = won();
  claim();
  claim({ contact: 'new@example.org', plaque: '', inside: 'Two\nlines' });
  assert.equal(ledger.claims.rows.size, 1);
  const [row] = ledger.claims.rows.values();
  assert.deepEqual([row.contact, row.plaque, row.inside], ['new@example.org', 'Riley', 'Two\nlines']);
});

test('nobody can claim before the year has turned, nor without a draw', () => {
  const { ledger, clock, people } = makeLedger(),
    [riley] = people('Riley');
  ledger.cast(riley.id, { use: 'music' });
  assert.equal(
    refusal(() => ledger.claim(riley.id, { ...LETTER, answer: '60' })),
    'not-yours',
  );
  clock.time = CHANGEOVER;
  assert.equal(
    refusal(() => ledger.claim(riley.id, { ...LETTER, answer: '60' })),
    'not-yours',
  );
});

test('the sum is the same for the same draw, never below zero, and its answer is right', () => {
  for (let i = 0; i < 500; i++) {
    const { question, answer } = skillTest(`d_${i}`),
      [, a, b, c, d] = /^\((\d+) × (\d+)\) \+ (\d+) − (\d+)$/.exec(question).map(Number);
    assert.equal(a * b + c - d, answer);
    assert.ok(answer > 0);
    assert.deepEqual(skillTest(`d_${i}`), { question, answer });
  }
  assert.ok(new Set(Array.from({ length: 500 }, (_, i) => skillTest(`d_${i}`).question)).size > 100);
});

// ---------------------------------------------------------------- another name

test('another draw: the first winner is out of the hat, their letter is gone, and the next one gets a new one', () => {
  const { ledger, clock, riley, sam, noor, draw, claim } = won();
  claim({ shown: true });
  for (const v of [riley, sam, noor]) ledger.letterRead(v.id);
  clock.time += DAY;
  const next = ledger.redraw(first);
  assert.equal(next.voters, '2');
  assert.equal(next.visitor_id, sam.id);
  assert.deepEqual([ledger.draws.get(draw.id).status, ledger.draws.get(draw.id).shown], ['passed', '']);
  assert.equal(ledger.claims.rows.size, 0, 'what the first one has sent is deleted');
  assert.deepEqual([ledger.me(riley.id).outcome.you, ledger.me(sam.id).outcome.you], ['voted', 'won']);
  assert.equal(ledger.me(sam.id).outcome.readAt, null, 'a new letter waits');
  assert.ok(ledger.me(noor.id).outcome.readAt, 'for the others nothing has changed');
  assert.equal(ledger.redraw(first).visitor_id, noor.id);
  const { id } = ledger.winner;
  assert.equal(ledger.redraw(first), null, 'nobody is left');
  assert.equal(ledger.winner.id, id, 'so the last draw stands');
});

test('there is no other draw before the first', () => {
  const { ledger, clock, people } = makeLedger(),
    [riley] = people('Riley');
  ledger.cast(riley.id, { use: 'music' });
  assert.equal(ledger.redraw(first), null);
  clock.time = CHANGEOVER;
  assert.equal(ledger.redraw(first), null);
  assert.equal(ledger.draws.rows.size, 0);
});

test('a winner who deletes everything passes the prize on, and leaves nothing behind', () => {
  const { ledger, riley, sam, draw, claim } = won();
  claim({ shown: true });
  ledger.discover(riley.id, 'gopher');
  ledger.link(riley.id, sam.share_id);
  ledger.addSession(riley.id, 'hash');
  ledger.erase(riley.id);
  assert.doesNotMatch(
    JSON.stringify(tablesOf(ledger, ['visitors', 'ballots', 'draws', 'claims', 'links', 'discoveries', 'sessions'])),
    new RegExp(`Riley|riley|${riley.id}|${riley.share_id}`),
  );
  assert.deepEqual([ledger.winner, ledger.draws.get(draw.id).status], [null, 'passed']);
  assert.equal(ledger.settle(first).visitor_id, sam.id);
  assert.equal(ledger.stats().voterCount, 2);
});

// ---------------------------------------------------------------- friends and secrets

test('a share link connects two visitors both ways, once, and says whether a friend has voted but not for what', () => {
  const { ledger, people } = makeLedger(),
    [riley, sam] = people('Riley', 'Sam');
  ledger.link(sam.id, riley.share_id);
  ledger.link(riley.id, sam.share_id);
  ledger.link(riley.id, riley.share_id);
  assert.equal(ledger.links.rows.size, 1);
  assert.deepEqual([ledger.me(riley.id).visitor.friends, ledger.me(riley.id).visitor.friendsVoted], [1, 0]);
  ledger.cast(sam.id, { use: 'barbecue' });
  assert.equal(ledger.me(riley.id).visitor.friendsVoted, 1);
  assert.doesNotMatch(JSON.stringify(ledger.me(riley.id)), /barbecue/);
  for (const shareId of ['', undefined, 'nothere', 7])
    assert.equal(
      refusal(() => ledger.link(sam.id, shareId)),
      'not-found',
    );
});

test('a secret is found once, and nobody has more brands than there are', () => {
  const { ledger, people } = makeLedger(),
    [riley] = people('Riley');
  for (const eggId of ['gopher', 'gopher', 'magpie']) ledger.discover(riley.id, eggId);
  assert.deepEqual(
    ledger.me(riley.id).discoveries.map((d) => d.eggId),
    ['gopher', 'magpie'],
  );
  for (const eggId of ['', 'x'.repeat(LIMITS.egg + 1), '<b>', 'a b', null, 7])
    assert.equal(
      refusal(() => ledger.discover(riley.id, eggId)),
      'invalid-egg',
    );
  for (let i = 0; i < LIMITS.eggs + 20; i++) ledger.discover(riley.id, `egg-${i}`);
  assert.equal(ledger.discoveries.rows.size, LIMITS.eggs);
  assert.equal(ledger.me(riley.id).visitor.brandCount, LIMITS.brands);
});

// ---------------------------------------------------------------- what people make of the files

const voter = (n, more) => ({
  id: `v_${n}`,
  first_name: ['Riley', 'Sam', 'Noor', 'Mei', 'Kofi'][n - 1],
  share_id: `s${n}`,
  created_at: '2026-12-01T00:00:00.000Z',
  tz: '',
  hat_check: '',
  letter_at: '',
  ...more,
});
const ballot = (n, more) => ({
  number: String(n),
  cast_at: '2026-12-02T00:00:00.000Z',
  changed_at: '2026-12-02T00:00:00.000Z',
  visitor_id: `v_${n}`,
  first_name: '',
  use: 'music',
  idea: '',
  why: '',
  status: 'active',
  flag: '',
  ...more,
});

test('a ballot typed or changed by hand is read generously', () => {
  const { ledger, clock, warned } = makeLedger();
  ledger.load({
    visitors: [1, 2, 3, 4, 5].map((n) => voter(n)),
    ballots: [
      ballot(1, { use: ' MUSIC ', status: '' }),
      ballot(2, { use: 'A home for music', status: ' Active ', number: '2.0' }),
      ballot(3, { status: 'VOID' }),
      ballot(4, { use: 'musci' }),
      ballot(5, { status: 'maybe' }),
    ],
  });
  assert.equal(ledger.stats().voterCount, 2);
  assert.equal(warned.length, 2);
  assert.match(warned.join(), /number 4 has a choice that is not on the ballot.*number 5 has a status/);
  assert.equal(ledger.ballots.get('4').use, 'musci', 'the keeper can still see what was meant');
  clock.time = CHANGEOVER;
  assert.deepEqual(
    ledger.count().filter((r) => r.votes),
    [{ use: 'music', votes: 2 }],
  );
  const drawn = new Set();
  for (const i of [0, 1]) {
    ledger.load({ draws: [] });
    drawn.add(ledger.settle(() => i).visitor_id);
  }
  assert.deepEqual([...drawn].sort(), ['v_1', 'v_2'], 'what does not count cannot win');
});

test('a second ballot of one visitor stays in the file, but only the first one counts', () => {
  const { ledger, clock, warned } = makeLedger();
  ledger.load({
    visitors: [voter(1), voter(2)],
    ballots: [ballot(1), ballot(2), ballot(7, { visitor_id: 'v_1', use: 'sports' }), ballot(1), ballot(8, { visitor_id: ' v_1 ' })],
  });
  assert.equal(ledger.ballots.rows.size, 4, 'the same row twice is one');
  assert.deepEqual(
    [...ledger.ballots.rows.values()].map((b) => [b.number, b.status]),
    [
      [1, 'active'],
      [2, 'active'],
      [7, 'void'],
      [8, 'void'],
    ],
  );
  assert.equal(ledger.ballots.stale, true, 'and the file is put right');
  assert.equal(warned.length, 2);
  assert.equal(ledger.stats().voterCount, 2);
  clock.time = CHANGEOVER;
  assert.equal(ledger.settle(() => 1).voters, '2');
});

test('a ballot without a number, or with one that is taken, gets the next free one', () => {
  const { ledger, people } = makeLedger();
  ledger.load({
    visitors: [1, 2, 3].map((n) => voter(n)),
    ballots: [ballot(5, { visitor_id: 'v_1' }), ballot(5, { visitor_id: 'v_2' }), ballot('', { visitor_id: 'v_3' })],
  });
  assert.deepEqual(
    ['v_1', 'v_2', 'v_3'].map((id) => ledger.numberOf(id)),
    [5, 6, 7],
  );
  const [ana] = people('Ana');
  assert.equal(ledger.cast(ana.id, { use: 'music' }).number, 8, 'and no number is given twice');
  ledger.erase(ana.id);
  const [dev] = people('Dev');
  assert.equal(ledger.cast(dev.id, { use: 'music' }).number, 9, 'nor given on');
});

test('only the word "passed" passes a prize on: any other slip leaves the draw as it was', () => {
  const { ledger } = makeLedger({ clock: makeClock(CHANGEOVER + DAY) });
  for (const [status, want] of [
    ['drawn', 'drawn'],
    ['', 'drawn'],
    ['pased', 'drawn'],
    ['void', 'drawn'],
    ['Claimed', 'claimed'],
    [' PASSED ', 'passed'],
  ]) {
    ledger.load({
      visitors: [voter(1), voter(2)],
      ballots: [ballot(1), ballot(2)],
      draws: [{ id: 'd_1', visitor_id: 'v_1', first_name: 'Riley', drawn_at: 'yesterday', voters: 'two', status, shown: 'no' }],
    });
    assert.equal(ledger.draws.get('d_1').status, want, status);
    assert.equal(ledger.settle(first)?.visitor_id, want === 'passed' ? 'v_2' : undefined);
  }
});

test('times come back from a spreadsheet in many shapes, all of them UTC', () => {
  const want = '2026-12-31T23:59:00.000Z';
  for (const typed of [
    want,
    '2026-12-31T23:59:00Z',
    '2026-12-31 23:59',
    '2026-12-31 23:59:00',
    '31.12.2026 23:59',
    '12/31/2026 11:59 PM',
    '12/31/2026 11:59:00 p.m.',
    '31/12/2026 23:59',
    '2026-12-31T17:59:00-06:00',
    'Thu, 31 Dec 2026 23:59:00 GMT',
    '46387.999305555553',
    '46387,9993055556',
  ])
    assert.equal(Date.parse(readTime(typed, 'nothing')), Date.parse(want), typed);
  assert.equal(readTime('2026-12-31', ''), '2026-12-31T00:00:00.000Z');
  for (const nonsense of ['', '   ', 'soon', '31.02.2026 10:00', '2026-12-31 25:00', '7', '463879', '1/1/0001 0:00', undefined, null])
    assert.equal(readTime(nonsense, 'before'), 'before', String(nonsense));
});

test('rows that make no sense cost nobody else anything', () => {
  const { ledger, warned } = makeLedger();
  ledger.load({
    visitors: [
      voter(1),
      voter(1, { first_name: 'Sam' }),
      voter(2, { id: '' }),
      voter(3, { first_name: '"Noor"', tz: 'Mars/Olympus', share_id: '', created_at: '?' }),
    ],
    ballots: [],
    links: [{ visitor_id: 'v_1' }, { visitor_id: 'v_1', friend_id: 'v_3' }],
    discoveries: [{ egg_id: 'gopher' }, { visitor_id: 'v_1', egg_id: 'gopher' }],
    sessions: [{}, { token_hash: 'x', visitor_id: 'v_1' }],
    claims: [{ full_name: 'nobody' }],
    draws: [{ visitor_id: 'v_1' }],
  });
  assert.equal(ledger.visitors.rows.size, 2);
  assert.equal(warned.length, 2);
  assert.equal(ledger.visitors.get('v_1').first_name, 'Riley', 'the first one stays');
  const noor = ledger.visitors.get('v_3');
  assert.deepEqual([noor.first_name, noor.tz, !!noor.share_id], ['Noor', 'America/Edmonton', true]);
  assert.deepEqual(
    ['links', 'discoveries', 'sessions', 'claims', 'draws'].map((name) => ledger[name].rows.size),
    [1, 1, 1, 0, 0],
  );
  assert.equal(ledger.bySession('x'), 'v_1');
});

test('a browser that signs in for the 21st time puts out the oldest one', () => {
  const { ledger, people } = makeLedger(),
    [riley, sam] = people('Riley', 'Sam');
  ledger.addSession(sam.id, 'other');
  for (let i = 1; i <= 21; i++) ledger.addSession(riley.id, `t${i}`);
  assert.deepEqual(
    [ledger.bySession('t1'), ledger.bySession('t2'), ledger.bySession('t21'), ledger.bySession('other')],
    [null, riley.id, riley.id, sam.id],
  );
});

test('the ledger runs without anything but a clock', () => {
  const l = new Ledger({ now: () => 0, changeover: () => 1, newId: () => 'x' });
  l.load({ visitors: [{}] }); // nobody listens to the warning
  assert.equal(l.stats().visitorCount, 0);
});
