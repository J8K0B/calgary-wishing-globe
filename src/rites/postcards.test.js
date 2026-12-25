import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARDS, LATE, cardById, next } from './postcards.js';

const ORDER = CARDS.filter((c) => !c.on).map((c) => c.id);
/** The days from `from` on, as '2026-12-25'. */
const day = (from, n) => new Date(Date.parse(`${from}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

test('nobody gets a postcard on the first day, unless a ballot is in the hat', () => {
  assert.equal(next({ day: '2026-12-25', days: 1 }), null);
  assert.equal(next({ day: '2026-12-25', days: 1, voted: true }), ORDER[0]);
  assert.equal(next({ day: '2026-12-26', days: 2 }), ORDER[0]);
  assert.equal(next({ day: '2026-12-26' }), null);
});

test('one a day, in their order, and one that was not read is still there the next day', () => {
  const read = {},
    came = [];
  for (let n = 0; n < ORDER.length + 3; n++) {
    const d = day('2026-11-30', n),
      id = next({ read, day: d, days: n + 1 });
    if (n === 3) {
      // did not feel like reading
      assert.equal(id, ORDER[2]);
      continue;
    }
    if (!id) continue;
    read[id] = d;
    came.push(id);
    assert.equal(next({ read, day: d, days: n + 1 }), null, 'the second one on the same day');
  }
  assert.deepEqual(came, ORDER);
});

test('days that were missed cost nothing: the next one is simply the next one', () => {
  const read = { [ORDER[0]]: '2026-12-20' };
  assert.equal(next({ read, day: '2027-03-02', days: 2 }), ORDER[1]);
});

test('the New Year’s card has its days, goes before all others, and comes once', () => {
  const card = CARDS.find((c) => c.on === 'new-year');
  if (!card) return;
  const read = { [ORDER[0]]: '2026-12-30' };
  assert.equal(next({ read, day: '2026-12-31', days: 3 }), ORDER[1]);
  assert.equal(next({ read, day: '2027-01-01', days: 4 }), card.id);
  assert.equal(next({ read, day: day('2027-01-01', LATE - 1), days: 4 }), card.id);
  assert.equal(next({ read, day: day('2027-01-01', LATE), days: 4 }), ORDER[1]);
  assert.equal(next({ read: { ...read, [card.id]: '2027-01-01' }, day: '2027-01-02', days: 5 }), ORDER[1]);
  // a stranger on New Year's Day has not been away yet
  assert.equal(next({ read: {}, day: '2027-01-01', days: 1 }), null);
  assert.equal(next({ read, day: '2026-01-01', days: 4 }), ORDER[1], 'not a year too early');
});

test('every card is whole', () => {
  assert.equal(new Set(CARDS.map((c) => c.id)).size, CARDS.length);
  for (const c of CARDS) {
    assert.equal(cardById[c.id], c);
    assert.ok(c.title && c.back && c.alt && c.look?.text, c.id);
    assert.ok(c.back.length <= 330, `${c.id} is too long for a postcard: ${c.back.length}`);
    assert.ok(c.title.length <= 34, `${c.id}: a title is one line`);
  }
});
