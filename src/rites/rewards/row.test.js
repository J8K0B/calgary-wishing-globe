import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Clock, fromWall } from '../../core/clock.js';
import { Memory } from '../../core/memory.js';
import { GIFTS, LEATHERS, PLACES, ahead, count, today } from './row.js';

/** Somebody comes by on these days, each time with a new page and the same memory. */
function visits(list) {
  const memory = new Memory({ guest: true });
  let had = [];
  return list.map(([y, m, d, h = 12, min = 0]) => {
    const clock = new Clock({ time: fromWall(y, m, d, h, min) }),
      v = memory.visit(clock),
      c = count({ had, days: v.streak });
    had = c.list;
    return { ...v, ...c };
  });
}
const days = (y, m, d, n) => Array.from({ length: n }, (_, i) => [y, m, d + i]);

test('fourteen days in a row, over New Year, bring everything on its day', () => {
  const all = visits(days(2026, 12, 25, 14));
  assert.deepEqual(
    all.map((v) => v.streak),
    Array.from({ length: 14 }, (_, i) => i + 1),
  );
  all.forEach((v, i) =>
    assert.deepEqual(
      v.fresh,
      GIFTS.filter((g) => g.days === i + 1).map((g) => g.id),
      `day ${i + 1}`,
    ),
  );
  assert.deepEqual(
    all.at(-1).list,
    ['pin', 'mitts', 'leather', 'stub', 'buckle', 'fireworks'], // the Brand Book counts on these names
  );
});

test('a day in Calgary ends at midnight in Calgary', () => {
  const v = visits([
    [2026, 12, 26, 23, 59],
    [2026, 12, 27, 0, 1],
    [2026, 12, 27, 23, 58],
    [2026, 12, 28, 6],
  ]);
  assert.deepEqual(
    v.map((x) => x.streak),
    [1, 2, 2, 3],
  );
  assert.deepEqual(
    v.map((x) => x.firstToday),
    [true, true, false, true],
  );
  assert.deepEqual(v[2].fresh, []); // the second visit of a day brings nothing twice
});

test('a missed day costs the row and nothing else', () => {
  const v = visits([...days(2027, 1, 3, 3), ...days(2027, 1, 9, 5)]);
  assert.deepEqual(v[2].list, ['pin', 'mitts']);
  assert.equal(v[3].streak, 1);
  assert.deepEqual(v[3].list, ['pin', 'mitts']);
  assert.deepEqual(v[3].fresh, []);
  assert.equal(v[3].next.id, 'leather');
  assert.equal(v[3].left, 4);
  assert.deepEqual(v[4].fresh, []); // the pin is not given again
  assert.deepEqual(v.at(-1).fresh, ['leather']);
});

test('pretending to be further along gives everything up to that day', () => {
  assert.deepEqual(count({ had: [], days: 7 }).fresh, ['pin', 'mitts', 'leather', 'stub']);
  assert.deepEqual(count({ had: null, days: 1 }).list, []);
  assert.deepEqual(count({ had: ['nonsense', 'pin'], days: 0 }).list, ['pin']);
  assert.equal(count({ had: [], days: 40 }).next, null);
});

test('the card always has something to say', () => {
  for (let streak = 1; streak < 20; streak++) {
    const t = today({ streak, days: streak });
    assert.ok(t.length > 10 && !/undefined|NaN/.test(t), t);
    const a = ahead(count({ had: [], days: streak }));
    assert.ok(!/undefined|NaN/.test(a), a);
  }
  assert.match(today({ streak: 1, days: 9 }, 4), /yours/);
  assert.match(ahead(count({ days: 1 })), /^Tomorrow: a pin/);
  assert.match(ahead(count({ had: ['pin'], days: 1 })), /^In two days: red mitts/);
  assert.match(ahead(count({ days: 14 })), /Come anyway/);
  assert.equal(PLACES, Math.max(...GIFTS.map((g) => g.days)));
  assert.equal(new Set(LEATHERS.map(([id]) => id)).size, 4);
});
