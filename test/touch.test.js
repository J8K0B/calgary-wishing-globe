import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Ray, Vector3 } from 'three';
import { Touch } from '../src/core/touch.js';

const make = (...things) => {
  const said = [],
    touch = new Touch({ bus: { emit: (name, d) => name === 'touch' && said.push(d.id) } });
  return { touch, said, things: things.map((t) => touch.add(t)) };
};

test('a finger beside a small thing finds it, unless something stands before it', () => {
  const { touch, things } = make({ id: 'flag', at: [0, 0, -46], r: 0.1 }),
    [flag] = things;
  const px = (dist) => dist * 0.00055, //                                          a phone, seen from the desk
    beside = new Ray(new Vector3(), new Vector3(0, -0.25, -46).normalize()); // ten pixels too low: this ray meets the ground five steps before the flag
  assert.equal(touch.pick(beside, px, 46), flag);
  assert.equal(touch.pick(beside, px, 41), null);
  assert.equal(
    touch.pick(beside, px, 41, null, () => true),
    flag,
    'the ground before it hides nothing',
  );
  assert.equal(
    touch.pick(beside, px, 41, null, () => false),
    null,
    'a roof before it does',
  );
  const other = () => false,
    never = () => assert.fail('no need to look');
  assert.equal(touch.pick(beside, px, 41, other, never), null);
});

test('one thing answers at most every 400 ms, however fast it is tapped; another one answers at once', (t) => {
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const { touch, said, things } = make({ id: 'hat', at: [0, 0, 0] }, { id: 'bell', at: [1, 0, 0] }),
    [hat, bell] = things;
  for (let i = 0; i < 10; i++, now += 150) touch.activate(hat);
  assert.equal(said.length, 4);
  touch.activate(bell);
  assert.equal(said.at(-1), 'bell');
  touch.activate(hat, 'key');
  assert.equal(said.length, 5, 'a key held down does not run through everything');
});
