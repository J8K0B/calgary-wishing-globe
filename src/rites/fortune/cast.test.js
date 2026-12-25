import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADVICE, NUMBERS, RANKS, RIDES } from './cards.js';
import { cast, deck } from './cast.js';

const key = (n) => new Date(Date.parse('2026-12-25T12:00:00Z') + n * 864e5).toISOString().slice(0, 10),
  days = (who, n) => Array.from({ length: n }, (_, i) => cast(who, key(i))),
  poor = (c) => !!RANKS[c.rank].kick;

test('one a day: asked twice, it is the same card, and it is a card for this visitor', () => {
  assert.deepEqual(cast('Riley', '2026-12-26'), cast('Riley', '2026-12-26'));
  const same = days('Riley', 60).filter((c, i) => c.verse === cast('Noor', key(i)).verse).length;
  assert.ok(same < 12, `Riley and Noor got the same card on ${same} of 60 days`);
});

test('forty rides, and all of them come up before one comes again', () => {
  assert.equal(RIDES.length, 40);
  for (const who of ['Riley', 'Mei', 'Kofi']) {
    const seen = [...deck(who, 7)].sort((a, b) => a - b);
    assert.deepEqual(seen, [...RIDES.keys()]);
  }
});

test('after a bad day comes a better one', () => {
  for (const who of ['Riley', 'Sam', 'Ana', 'Dev', 'Joss', '']) {
    const all = days(who, 400);
    all.forEach((c, i) => assert.ok(!(i && poor(c) && poor(all[i - 1])), `${who}, ${c.day}`));
    const share = all.filter(poor).length / all.length;
    assert.ok(share > 0.2 && share < 0.4, `${share}`);
  }
});

test('every rank comes up, the best day more often than the worst', () => {
  const n = (rank) => RIDES.filter((r) => r.rank === rank).length;
  for (const rank of Object.keys(RANKS)) assert.ok(n(rank) >= 3, rank);
  assert.ok(n('yahoo') > n('deerfoot'));
  for (const r of RIDES) assert.ok(RANKS[r.rank] && r.verse.length === 4);
});

test('three pieces of advice of three kinds, in the tone of the day, and a number with a story', () => {
  for (const c of days('Riley', 120)) {
    assert.equal(new Set(c.advice.map((a) => a.id)).size, 3);
    for (const a of c.advice) assert.ok(ADVICE.find((q) => q.id === a.id)[RANKS[c.rank].tone].includes(a.line));
    assert.ok(NUMBERS.some(([n, note]) => n === c.number && note === c.note));
  }
});
