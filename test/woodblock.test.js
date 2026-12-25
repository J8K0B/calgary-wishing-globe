import test from 'node:test';
import assert from 'node:assert/strict';
import { isMountain } from '../src/eggs/woodblock/gesture.js';

// Strokes as a finger draws them, in screen coordinates 0..1 with v up.
const stroke = (f, n = 24, x0 = 0.3, x1 = 0.7) =>
  Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    return [x0 + (x1 - x0) * t, 0.35 + 0.25 * f(t)];
  });
const tent = (t) => 1 - Math.abs(2 * t - 1),
  steep = (t) => Math.min(0.94, tent(t) ** 1.7 * 1.06),
  shaky = (f, s) => (t) => f(t) + 0.05 * Math.sin(t * 47 * s);

test('mountains pass, from either side, steep or gentle, by a shaky hand', () => {
  for (const f of [tent, steep, (t) => Math.sin(Math.PI * t), shaky(tent, 1), shaky(steep, 1.7)]) {
    assert.ok(isMountain(stroke(f), 1.6));
    assert.ok(isMountain(stroke(f).reverse(), 1.6));
  }
  assert.ok(isMountain(stroke(tent, 24, 0.2, 0.8), 390 / 844), 'on a phone held upright');
  assert.ok(
    isMountain(
      stroke((t) => (t < 0.38 ? t / 0.38 : (1 - t) / 0.62)),
      1.6,
    ),
    'summit off the middle',
  );
  assert.ok(
    isMountain(
      [
        [0.3, 0.3],
        [0.4, 0.42],
        [0.5, 0.55],
        [0.6, 0.43],
        [0.7, 0.31],
      ],
      1.6,
    ),
    'few points',
  );
});
test('other strokes do not', () => {
  const no = (p, why, a = 1.6) => assert.ok(!isMountain(p, a), why);
  no(
    stroke(() => 0.5),
    'a line',
  );
  no(
    stroke((t) => t),
    'a slope',
  );
  no(
    stroke((t) => 1 - tent(t)),
    'a valley',
  );
  no(stroke(tent, 24, 0.49, 0.52), 'a scratch');
  no(
    stroke((t) => Math.abs(Math.sin(t * Math.PI * 3))),
    'waves',
  );
  no(
    stroke((t) => 0.5 + 0.5 * Math.sin(t * 25)),
    'a zigzag',
  );
  no(
    Array.from({ length: 30 }, (_, i) => {
      const a = (i / 29) * 6.283;
      return [0.5 + 0.1 * Math.cos(a), 0.5 + 0.16 * Math.sin(a)];
    }),
    'a circle',
  );
  no(
    stroke((t) => (t < 0.08 ? t / 0.08 : (1 - t) / 0.92)),
    'a cliff',
  );
  no([], 'nothing');
  no(null, 'nothing at all');
  no(
    [
      [0.3, 0.3],
      [0.5, 0.6],
      [0.7, 0.3],
    ].slice(0, 2),
    'half of it',
  );
});
