import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, byId } from '../../eggs/catalog.js';
import { LENGTHS, NEW_YEAR, VOTE, brandOf, lasts, laterOf, leftOf, levelOf, longerOf, minutesOf, nearest, stopsOf } from './stops.js';

const none = new Set(),
  seen = (level) => new Set(stopsOf(level).map(brandOf));

test('short, medium and full bring 7, 17 and 39 brands in 2, 5 and 10 minutes, and three wait for the New Year', () => {
  assert.deepEqual(
    [1, 2, 3].map((l) => stopsOf(l).length),
    [7, 17, 39],
  );
  assert.deepEqual(
    [1, 2, 3].map((l) => minutesOf(l, none)),
    [2, 5, 10],
  );
  assert.equal(laterOf(none), 3);
  assert.equal(stopsOf(3).length + laterOf(none), CATALOG.length);
  assert.equal(stopsOf(3, true).length, CATALOG.length, 'after the turn of the year the full walk has them all');
  assert.equal(minutesOf(3, none, true), 13);
});

test('every secret has its place, and only one', () => {
  const all = [...stopsOf(3), ...NEW_YEAR.stops].map(brandOf);
  assert.equal(new Set(all).size, all.length);
  for (const id of all) assert.ok(byId[id], id);
  assert.equal(all.length, CATALOG.length);
});

test('it begins at the hat and under the roof, and the ballot comes before anything else', () => {
  assert.deepEqual(
    stopsOf(1)
      .slice(0, 3)
      .map((s) => s.id),
    ['white-hat', 'under-the-roof', 'vote'],
  );
  for (const l of [1, 2, 3]) assert.equal(stopsOf(l).filter((s) => s === VOTE).length, 1);
  assert.equal(byId[VOTE.id], undefined, 'its id is none of the catalogue');
});

test('whoever goes on after a shorter walk sees nothing twice', () => {
  assert.equal(leftOf(2, seen(1)).length, 10);
  assert.equal(minutesOf(2, seen(1)), 3);
  assert.equal(leftOf(3, seen(2)).length, 22);
  assert.equal(minutesOf(3, seen(2)), 5);
  assert.equal(minutesOf(3, seen(1)), 8);
  assert.equal(leftOf(3, seen(3)).length, 0);
  assert.equal(minutesOf(3, seen(3)), 0);
  assert.equal(longerOf(1, seen(1)), 2);
  assert.equal(longerOf(1, seen(2)), 3);
  assert.equal(longerOf(2, seen(3)), 0);
  assert.equal(longerOf(3, none), 0);
  assert.equal(longerOf(4, seen(1)), 0, 'after the brands of the New Year nothing follows by itself');
});

test('what cannot be shown is passed over: secrets nobody has built, and the ballot of somebody who has voted', () => {
  const can = (id) => id !== 'vote' && id !== 'chinook';
  assert.deepEqual(
    stopsOf(1, false, can).map((s) => s.id),
    ['white-hat', 'under-the-roof', 'hidy-and-howdy', 'midway-wheel', 'coast-line'],
  );
  assert.equal(minutesOf(1, none, false, can), 2);
  const unvoted = seen(3);
  unvoted.delete('second-life');
  assert.equal(longerOf(0, unvoted), 0, 'nobody is sent on a whole walk only for the ballot');
  assert.deepEqual(leftOf(1, unvoted), [VOTE]);
});

test('once the hat has gone round there is no ballot, but the secret behind it can still be seen', () => {
  assert.ok(!stopsOf(3, true).includes(VOTE));
  assert.ok(stopsOf(3, true).some((s) => s.id === VOTE.brand));
  const unvoted = new Set([...seen(3), ...NEW_YEAR.stops.map((s) => s.id)]);
  unvoted.delete(VOTE.brand);
  assert.equal(longerOf(0, unvoted, true), 1);
  assert.equal(minutesOf(1, unvoted, true), 1);
});

test('the evening only goes forward, from the afternoon through the night and the next day to dusk again', () => {
  const hours = stopsOf(3)
    .filter((s) => s !== VOTE)
    .map((s) => s.hour);
  for (let i = 1; i < hours.length; i++) assert.ok(hours[i] > hours[i - 1], `the stop at ${hours[i]} comes too early`);
  assert.equal(nearest(12, 15.9), 12);
  assert.equal(nearest(23, 15.9), 23);
  assert.equal(nearest(2, 15.9), 26);
  assert.equal(nearest(2, 40), 50);
  assert.equal(nearest(21, 28), 21);
});

test('a stop waits for its brand, and for a slow reader', () => {
  const [stop] = LENGTHS[0].stops;
  assert.equal(lasts(stop, 10, null), Infinity);
  assert.ok(lasts(stop, 10, 3) >= 17);
  assert.ok(lasts(stop, 10, 20) >= 24);
  assert.ok(lasts(stop, 60, 3) > 20);
  assert.ok(lasts(VOTE, 20, 0) < 10, 'whoever puts the ballot down is not kept waiting');
});

test('the lengths go by their names', () => {
  assert.deepEqual(['short', 'medium', 'full', 'new-year', 'off', null].map(levelOf), [1, 2, 3, 4, 0, 0]);
});
