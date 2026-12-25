import test from 'node:test';
import assert from 'node:assert/strict';
import { FOOT, Ride, SECONDS, SPOTS, way } from './rodeo-ride.js';
import { BARREL, OVAL } from './rodeo.js';

const run = (hold, start = {}) => {
  const said = [],
    r = new Ride((e) => said.push([e, time]));
  let time = 0;
  r.start(start);
  while (time < 60 && !(time > 1 && r.ready)) {
    r.step(1 / 60, hold(r));
    time += 1 / 60;
  }
  return { r, said: said.map((s) => s[0]), when: Object.fromEntries(said), time };
};

test('whoever holds on for eight seconds has it, and everybody gets home', () => {
  for (const [hold, start] of [
    [(r) => r.t > 0.6, {}],
    [() => false, { auto: true }],
  ]) {
    // prettier-ignore
    const { said, when, time } = run(hold, start);
    assert.deepEqual(said, ['nod', 'gate', 'half', 'made', 'off', 'home', 'leap', 'ready']);
    assert.ok(Math.abs(when.made - when.gate - SECONDS) < 0.05);
    assert.ok(time < 26, `ready again after ${time.toFixed(1)} s`);
  }
});

test('whoever lets go lands softly, and may try again', () => {
  for (const until of [2.6, 4, 5.5, 7.3]) {
    const { said, time, r } = run((x) => x.phase === 'ride' && x.t < until);
    assert.deepEqual(
      said.filter((s) => s !== 'half'),
      ['nod', 'gate', 'slip', 'land', 'home', 'leap', 'ready'],
    );
    assert.ok(time < 24, `ready again after ${time.toFixed(1)} s`);
    assert.ok(r.start());
  }
  // a hand that closes again in time has never let go
  assert.ok(run((x) => !(x.t > 3 && x.t < 3.3)).said.includes('made'));
  // somebody who never took hold has time to read what to do
  const { when } = run(() => false);
  assert.ok(when.slip - when.gate > 2);
});

test('it stays in the ring and off the clown', () => {
  const p = {};
  for (let q = 0; q < 6; q += 0.02) {
    way(q, p);
    const nose = [p.x + Math.sin(p.h) * 0.42, p.z + Math.cos(p.h) * 0.42];
    if (q > 0.8) assert.ok(Math.hypot(nose[0] / OVAL.a, nose[1] / OVAL.b) < 0.93, `nose at ${nose}`);
    assert.ok(Math.hypot(nose[0] - BARREL[0], nose[1] - BARREL[1]) > 0.12, `nose and barrel at ${nose}`);
  }
  for (const [x, z] of [...SPOTS, FOOT.left, FOOT.right]) assert.ok(Math.hypot(x / OVAL.a, z / OVAL.b) < 0.9);
});
