import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOME } from '../../core/layout.js';
import { fromWall, wallHours } from '../../core/clock.js';
import { deepAt, nextAfter, writtenAt } from './when.js';
import { HATCH, PATCH, ROOM, fromMap, steps, toMap } from './steps.js';

const HOUR = 3.6e6;

test('somebody is up there once a day, before the sun is', () => {
  // a year and a half, at odd hours
  for (let t = fromWall(2026, 12, 24, 0, 13); t < fromWall(2028, 6, 1); t += 7.3 * HOUR) {
    const was = writtenAt(t),
      next = nextAfter(t);
    assert.ok(was <= t && t < next, 'between the last time and the next');
    assert.ok(Math.abs(next - was - 24 * HOUR) < 0.1 * HOUR, 'a day apart');
    assert.equal(writtenAt(next), next);
    assert.equal(nextAfter(was - 1), was);
    const h = wallHours(was);
    assert.ok(h > 4.5 && h < 9.5, `at ${h}`);
  }
  assert.ok(Math.abs(wallHours(writtenAt(fromWall(2026, 12, 29, 15))) - 9.1) < 0.2, 'about nine in the last week of December');
});

test('it is freshest in the morning, can still be read at night, and has gone when they come again', () => {
  const at = writtenAt(fromWall(2026, 12, 29, 15));
  assert.equal(deepAt(at + 1), 1);
  let last = 1;
  for (let h = 0; h < 23.4; h += 0.5) {
    const d = deepAt(at + h * HOUR + 1);
    assert.ok(d <= last && d > 0.5, `${h}: ${d}`);
    last = d;
  }
  assert.ok(deepAt(nextAfter(at) - 60e3) < 0.05);
  assert.equal(deepAt(nextAfter(at)), 1);
  assert.equal(deepAt(at + HOUR, 1), 0);
  assert.ok(deepAt(at + HOUR, 0.5) < 0.51);
});

test('every name fits on the roof, and nobody steps over the edge', () => {
  for (const name of [
    'Al',
    'Bo',
    'Riley',
    'Zoë',
    'Christopher',
    'Maximiliana-Josephine',
    'Łukasz',
    'D’Arcy',
    'Анна',
    'Mary Ann',
    'Ng',
    'I',
  ]) {
    const s = steps(name);
    assert.ok(s, name);
    const [u0, v0, u1, v1] = s.box;
    assert.ok(u1 - u0 <= ROOM.wide + 1e-6 && v1 - v0 <= ROOM.high + 1e-6, `${name} is too large`);
    assert.ok(s.prints.length > 40 && s.prints.length < 2400, `${name}: ${s.prints.length} steps`);
    let before = -1;
    for (const [u, v, , , o, deep] of s.prints) {
      assert.ok(o >= before && o <= 1, 'one after the other');
      before = o;
      assert.ok(deep > 0 && deep <= 1);
      assert.ok(
        u > PATCH[0] && u < PATCH[2] && v > PATCH[1] && v < PATCH[3],
        `${name}: ${u.toFixed(2)} ${v.toFixed(2)} lies beside the sheet`,
      );
      const [x, z] = toMap(u, v);
      assert.ok(Math.hypot(x - DOME.x, z - DOME.z) < DOME.r - 0.2, `${name} walks off the roof`);
    }
  }
});

test('they come out of the hatch and go back into it', () => {
  const { prints } = steps('Riley'),
    far = ([u, v]) => Math.hypot(u - HATCH[0], v - HATCH[1]);
  assert.ok(far(prints[0]) < 0.12 && far(prints.at(-1)) < 0.12);
  const [x, z] = toMap(...HATCH),
    [u, v] = fromMap(x, z);
  assert.ok(Math.abs(u - HATCH[0]) < 1e-9 && Math.abs(v - HATCH[1]) < 1e-9);
});

test('a letter this hand does not know is left to a font', () => {
  assert.equal(steps('Ali नीला'), null);
  assert.equal(steps('علي'), null);
});
