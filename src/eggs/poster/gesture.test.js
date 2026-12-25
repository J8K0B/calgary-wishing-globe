import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read } from './gesture.js';

const line = (f, n = 40) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const shaky = (p, by = 0.004) => p.map(([u, v], i) => [u + by * Math.sin(i * 2.3), v + by * Math.sin(i * 1.7 + 1)]);
const roof = (depth = 0.1, w = 0.4) => line((t) => [0.3 + w * t, 0.5 + depth * (2 * t - 1) ** 2]);
const via = (...q) => q.slice(1).flatMap(([x, y], i) => line((t) => [q[i][0] + (x - q[i][0]) * t, q[i][1] + (y - q[i][1]) * t], 8));

test('the roof of the Dome, drawn from either side, steady or not', () => {
  assert.equal(read(roof()), 'saddle');
  assert.equal(read(roof().reverse()), 'saddle');
  assert.equal(read(shaky(roof())), 'saddle');
  assert.equal(read(roof(0.05)), 'saddle', 'a shallow one');
  assert.equal(read(roof(0.2, 0.3)), 'saddle', 'a deep one');
  assert.equal(read(line((t) => [0.2 + 0.5 * t, 0.5 + 0.16 * (2 * t - 1) ** 2 + 0.05 * t])), 'saddle', 'seen a little from the side');
  assert.equal(read(roof(0.08, 0.5), 0.46), 'saddle', 'on a phone');
});
test('the whole building in one line is the roof as well', () => {
  assert.equal(read([[0.3, 0.42], [0.3, 0.46], ...roof(), [0.7, 0.46], [0.7, 0.42]]), 'saddle', 'with its walls');
  assert.equal(read([...roof(), ...line((t) => [0.7 - 0.4 * t, 0.6 - 0.17 * Math.sin(Math.PI * t)])]), 'saddle', 'out and back underneath');
});
test('a moustache has two humps, or two bows and its tips turned up', () => {
  const humps = line((t) => [0.3 + 0.4 * t, 0.4 + 0.13 * Math.abs(Math.sin(2 * Math.PI * t)) ** 0.8]);
  assert.equal(read(humps), 'moustache');
  assert.equal(read(shaky(humps)), 'moustache');
  assert.equal(read(humps.toReversed(), 1.6), 'moustache');
  assert.equal(read(line((t) => [0.3 + 0.4 * t, 0.5 - 0.09 * Math.abs(Math.sin(2 * Math.PI * t))])), 'moustache', 'hanging twice');
  assert.equal(
    read(via([0.3, 0.52], [0.34, 0.45], [0.42, 0.53], [0.48, 0.5], [0.5, 0.485], [0.52, 0.5], [0.58, 0.53], [0.66, 0.45], [0.7, 0.52])),
    'moustache',
    'waxed',
  );
});
test('its two halves may be drawn one after the other', () => {
  const bow = (from, to, high) => line((t) => [from + (to - from) * t, 0.5 + high * Math.sin(Math.PI * t) ** 0.8]);
  assert.equal(read([...bow(0.49, 0.3, 0.1), null, ...bow(0.52, 0.7, 0.1)]), 'moustache', 'from the nose outward');
  assert.equal(read([...bow(0.7, 0.51, 0.08), null, ...bow(0.3, 0.49, 0.1)]), 'moustache', 'the right one first');
  assert.equal(read([...bow(0.49, 0.3, -0.08), null, ...bow(0.51, 0.7, -0.08)]), 'moustache', 'hanging');
  assert.equal(read(bow(0.49, 0.3, 0.1)), '', 'one half is none yet');
  assert.equal(read([...bow(0.3, 0.36, 0.05), null, ...bow(0.6, 0.7, 0.05)]), '', 'far apart');
});
test('anything else stays a drawing', () => {
  assert.equal(read(line((t) => [0.3 + 0.4 * t, 0.5 + 0.002 * t])), '', 'a line');
  assert.equal(read(line((t) => [0.3 + 0.4 * t, 0.5 + 0.2 * Math.sin(Math.PI * t)])), '', 'a hill');
  assert.equal(read(via([0.3, 0.7], [0.5, 0.4], [0.7, 0.7])), '', 'the letter V');
  assert.equal(read(line((t) => [0.5 + 0.15 * Math.cos(2 * Math.PI * t), 0.5 + 0.15 * Math.sin(2 * Math.PI * t)])), '', 'a circle');
  assert.equal(read(via([0.5, 0.3], [0.5, 0.7])), '', 'an upright stroke');
  assert.equal(read(via([0.3, 0.3], [0.7, 0.7])), '', 'a slope');
  assert.equal(read(roof(0.02, 0.05)), '', 'something tiny');
  const heart = line((t) => { const a = 2 * Math.PI * t; return [0.5 + 0.012 * 16 * Math.sin(a) ** 3, 0.5 + 0.012 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; }); // prettier-ignore
  assert.equal(read(heart), '', 'a heart');
  assert.equal(read(line((t) => [0.3 + 0.4 * t, 0.5 + 0.05 * Math.sin(8 * Math.PI * t)])), '', 'a wave');
  const tip = (j) => [0.5 + 0.13 * Math.sin((j * 4 * Math.PI) / 5), 0.5 + 0.13 * Math.cos((j * 4 * Math.PI) / 5)];
  assert.equal(read(via(...[0, 1, 2, 3, 4, 5].map(tip))), '', 'a star');
  assert.equal(read([]), '');
  assert.equal(read(null), '');
});
