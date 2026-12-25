import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RIM_LAMPS } from '../../core/layout.js';
import * as when from './when.js';

const { HOUR, RING, TEN, goldAfter, goldAt, wheelAt } = when;

test('there are as many lamps as on the Dome', () => assert.equal(RING, RIM_LAMPS));

test('in the last hour the lamps turn to gold one by one, and the last ten seconds have one each', () => {
  assert.equal(goldAt(HOUR + 5), 0);
  assert.equal(goldAt(HOUR), 0);
  assert.equal(goldAt(0), RING);
  let was = 0;
  for (let left = HOUR; left > 0; left -= 0.5) {
    const n = goldAt(left);
    assert.ok(Number.isInteger(n) && n >= was && n <= RING, `${n} at ${left}`);
    assert.ok(n - was <= 1, `${n - was} at once at ${left}`);
    was = n;
  }
  for (let left = 1; left <= TEN; left++) assert.equal(goldAt(left), RING - left);
});

test('in a rehearsal they do so in four seconds', () => {
  const from = -when.LATE;
  assert.equal(goldAt(from, from), 0);
  assert.equal(goldAt(TEN, from), RING - TEN);
  assert.ok(goldAt(from - 2, from) > 80);
});

test('after the stroke the ring stays golden until the hat goes round, and then it is everybody’s own lamps again', () => {
  assert.equal(goldAfter(0), RING);
  assert.equal(goldAfter(when.HAT), RING);
  assert.equal(goldAfter(when.END), 0);
});

test('the wheel counts minutes, then tens, then every second', () => {
  assert.equal(wheelAt(HOUR)[0], '60');
  assert.equal(wheelAt(120)[0], '2');
  assert.equal(wheelAt(119), null);
  assert.equal(wheelAt(60)[0], '1');
  assert.deepEqual(
    [50, 45, 20, 11, 10, 3, 1].map((s) => wheelAt(s)?.[0]),
    ['50', undefined, '20', undefined, '10', '3', '1'],
  );
  assert.equal(wheelAt(0), null);
});

test('the scenes come in order', () => {
  const { START, STIR, COUNT, LATE, GREET, MUSIC, YEAR, MORE, HAT, TOSS, GOLD, AWAY, HOWL, POST, SNOW, SHORT, END } = when,
    all = [START, STIR, COUNT, LATE, -TEN, 0, GREET, MUSIC, YEAR, MORE, HAT, TOSS, GOLD, AWAY, HOWL, POST, SNOW, SHORT, END];
  assert.deepEqual(
    all,
    [...all].sort((a, b) => a - b),
  );
  assert.ok(when.isShort(Date.parse('2027-02-05'), Date.parse('2027-01-01')));
  assert.ok(!when.isShort(Date.parse('2027-01-20'), Date.parse('2027-01-01')));
});
