// The one clock of the page: what ?time= and ?seed= do to it, and Calgary's hours, which stay six behind UTC all year.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHANGEOVER_AT, UTC_OFFSET, YEAR, calgaryDay } from '../shared/config.js';
import { calgaryTime } from '../shared/draw.js';
import { Clock, fromWall, wall, wallHours } from '../src/core/clock.js';

const TURN = Date.parse('2027-01-01T00:00:00-06:00'),
  NOW = Date.parse('2026-12-22T12:00:00-06:00');

test('?time= waits until the globe is open, then time goes on from there', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const c = new Clock({ time: TURN - 30000 });
  assert.equal(c.countdown(), '0m 30s');
  t.mock.timers.tick(95000); // a slow machine is still building the world
  assert.equal(c.countdown(), '0m 30s');
  assert.equal(c.turned, false);
  c.start();
  assert.equal(c.now(), TURN - 30000);
  t.mock.timers.tick(29000);
  assert.equal(c.turned, false);
  c.start();
  t.mock.timers.tick(1000);
  assert.equal(c.turned, true, 'starting twice changes nothing');
});

test('without ?time= it is the real clock from the first moment', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const c = new Clock();
  assert.equal(c.countdown(), '9d 12h');
  t.mock.timers.tick(3.6e6);
  assert.equal(c.now(), NOW + 3.6e6);
  c.start();
  assert.equal(c.now(), NOW + 3.6e6);
});

test('the changeover is one instant, midnight in Calgary, and the server can move it', () => {
  assert.equal(new Clock().changeover, TURN);
  const c = new Clock({ time: TURN - 1, changeoverAt: '2027-01-01T06:00:00Z' });
  assert.equal(c.turned, false);
  assert.equal(c.msToChangeover(), 1);
  c.changeover = TURN - 1;
  assert.equal(c.turned, true);
  assert.equal(c.countdown(), '0m 00s');
});

test('Calgary is six hours behind UTC all year, whatever this machine believes about its summers', () => {
  assert.equal(UTC_OFFSET, -6);
  assert.equal(Date.parse(CHANGEOVER_AT), fromWall(YEAR, 1, 1));
  for (const [utc, day, hour] of [
    ['2027-01-01T05:59:59Z', '2026-12-31', 24 - 1 / 3600],
    ['2027-01-01T06:00:00Z', '2027-01-01', 0],
    ['2027-07-09T05:59:59Z', '2027-07-08', 24 - 1 / 3600], // in July as well: the clocks no longer change
    ['2027-07-09T18:30:00Z', '2027-07-09', 12.5],
  ]) {
    const ms = Date.parse(utc),
      c = new Clock({ time: ms });
    assert.equal(calgaryDay(ms), day, utc);
    assert.equal(c.dayKey(), day, utc);
    assert.ok(Math.abs(wallHours(ms) - hour) < 1e-6 && Math.abs(c.hours() - hour) < 1e-6, utc);
  }
  const d = wall(fromWall(2027, 7, 9, 14, 5, 6));
  assert.deepEqual([d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()], [2027, 6, 9, 14, 5]);
  assert.deepEqual(new Clock({ time: fromWall(2027, 1, 1, 0, 30) }).monthDay(), { month: 1, day: 1, year: 2027, weekday: 5 });
  assert.equal(calgaryTime(TURN), 'January 1, 2027 at 12:00 a.m.');
  assert.equal(calgaryTime(Date.parse('2027-07-09T18:30:00Z')), 'July 9, 2027 at 12:30 p.m.');
  assert.equal(wallHours(-1), 24 - 6 - 1 / 3.6e6, 'also long ago');
});

test('photo mode turns the hour of the light, and neither the day nor the vote', () => {
  const c = new Clock({ time: fromWall(2026, 12, 31, 20) });
  c.scrubHours = 6.5;
  assert.equal(c.hours(), 6.5);
  assert.equal(c.sceneDate().getTime(), fromWall(2026, 12, 31, 6, 30));
  c.scrubHours = 24.5;
  assert.equal(c.sceneDate().getTime(), fromWall(2027, 1, 1, 0, 30));
  assert.deepEqual([c.dayKey(), c.turned, c.countdown()], ['2026-12-31', false, '4h 0m']);
});

test('the day has its own luck, and ?seed= pins it', () => {
  const roll = (o, name = 'weather') => new Clock(o).daily(name)(),
    day = fromWall(2026, 12, 24, 10);
  assert.equal(roll({ time: day }), roll({ time: fromWall(2026, 12, 24, 23, 59) }), 'the same all day in Calgary');
  assert.notEqual(roll({ time: day }), roll({ time: fromWall(2026, 12, 25) }), 'another tomorrow');
  assert.equal(roll({ time: day, seed: 42 }), roll({ time: day + 864e5, seed: 42 }));
  assert.notEqual(roll({ time: day, seed: 42 }), roll({ time: day, seed: 43 }));
  assert.notEqual(roll({ time: day }), roll({ time: day }, 'hound'));
});

test('a device that runs fast or slow follows the server, one that was set to another day is believed', () => {
  const c = new Clock(),
    near = (a, b) => Math.abs(a - b) < 50;
  c.agree(Date.now() - 90e3);
  assert.ok(near(c.now(), Date.now() - 90e3));
  c.agree(Date.now() + 1200);
  assert.ok(near(c.now(), Date.now() - 90e3), 'a second or two is the way the answer took');
  for (const hour of [36e5, -36e5]) {
    const byHand = new Clock();
    byHand.agree(Date.now() + hour);
    assert.ok(near(byHand.now(), Date.now() + hour), 'an hour, where a device does not know yet that Alberta keeps its summer time');
  }
  const set = new Clock();
  set.agree(Date.now() - 9 * 864e5);
  assert.ok(near(set.now(), Date.now()));
  const time = TURN - 30e3,
    shifted = new Clock({ time });
  shifted.agree(Date.now() - 90e3);
  assert.equal(shifted.now(), time);
});
