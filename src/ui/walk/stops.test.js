import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, byId } from '../../eggs/catalog.js';
import { LENGTHS, NEW_YEAR, WISH, lasts, laterOf, leftOf, levelOf, longerOf, minutesOf, nearest, stampsOf, stopsOf } from './stops.js';

const none = new Set(),
  seen = (level) => new Set(stopsOf(level).map((s) => s.id));

test('short, medium and full bring 6, 16 and 38 stamps in 2, 5 and 10 minutes, and four wait for the New Year', () => {
  assert.deepEqual(
    [1, 2, 3].map((l) => stampsOf(l)),
    [6, 16, 38],
  );
  assert.deepEqual(
    [1, 2, 3].map((l) => minutesOf(l, none)),
    [2, 5, 10],
  );
  assert.equal(laterOf(none), 4);
  assert.equal(stampsOf(3) + laterOf(none), CATALOG.length);
  assert.equal(stampsOf(3, true), CATALOG.length, 'after the turn of the year the full walk has them all');
  assert.equal(minutesOf(3, none, true), 12);
});

test('every secret has its place, and only one', () => {
  const all = [...stopsOf(3), ...NEW_YEAR.stops].map((s) => s.id).concat(WISH);
  assert.equal(new Set(all).size, all.length);
  for (const id of all) assert.ok(byId[id], id);
  assert.equal(all.length, CATALOG.length);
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
  assert.equal(longerOf(4, seen(1)), 0, 'after the stamps of the New Year nothing follows by itself');
});

test('the evening only goes forward, from dusk through the night and the next day to dusk again', () => {
  const hours = stopsOf(3).map((s) => s.hour);
  for (let i = 1; i < hours.length; i++) assert.ok(hours[i] > hours[i - 1], `${stopsOf(3)[i].id} comes too early`);
  assert.equal(nearest(12, 15.9), 12);
  assert.equal(nearest(23, 15.9), 23);
  assert.equal(nearest(2, 15.9), 26);
  assert.equal(nearest(2, 40), 50);
  assert.equal(nearest(21, 28), 21);
});

test('a stop waits for its stamp, and for a slow reader', () => {
  const [stop] = LENGTHS[0].stops;
  assert.equal(lasts(stop, 10, null), Infinity);
  assert.ok(lasts(stop, 10, 3) >= 17);
  assert.ok(lasts(stop, 10, 20) >= 24);
  assert.ok(lasts(stop, 60, 3) > 20);
});

test('the lengths go by their names', () => {
  assert.deepEqual(['short', 'medium', 'full', 'new-year', 'off', null].map(levelOf), [1, 2, 3, 4, 0, 0]);
});
