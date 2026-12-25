import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RIM_LAMPS } from '../../core/layout.js';
import * as when from './when.js';

const { HOUR, RING, TEN, lampsAfter, lampsAt, wheelAt } = when;

test('there are as many lamps as on the Dome', () => assert.equal(RING, RIM_LAMPS));

test('in the last hour the lamps go out one by one, and the last ten seconds have one each', () => {
  for (const total of [0, 1, 7, 10, 11, 142, 188, 640]) {
    assert.equal(lampsAt(HOUR, total), total);
    assert.equal(lampsAt(0, total), total);
    let was = total;
    for (let left = HOUR; left > 0; left -= 0.5) {
      const n = lampsAt(left, total);
      assert.ok(Number.isInteger(n) && n <= was && n >= 0, `${n} of ${total} at ${left}`);
      if (total <= RING && left < HOUR - 1 && left > TEN) assert.ok(was - n <= 1, `${was - n} at once at ${left}`);
      was = n;
    }
    for (let left = 1; left <= TEN; left++) assert.equal(lampsAt(left, total), Math.min(left, total));
  }
});

test('in a rehearsal they do so in four seconds', () => {
  const from = -when.LATE;
  assert.equal(lampsAt(from, 142, from), 142);
  assert.equal(lampsAt(TEN, 142, from), TEN);
  assert.ok(lampsAt(from - 2, 142, from) < 90);
});

test('after the stroke the light runs once round the ring, and those that somebody has lit stay', () => {
  for (const total of [0, 1, 142, 188, 640]) {
    assert.equal(lampsAfter(0, total), 0);
    assert.equal(lampsAfter(2, total), Math.max(total, RING));
    assert.equal(lampsAfter(when.HAT, total), Math.max(total, RING));
    assert.equal(lampsAfter(when.END, total), total);
  }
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
