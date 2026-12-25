import { clamp, lerp, smoothstep } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { arm } from '../plaza/poses.js';

// How one stands, sits and flies on two long skis. The skis hang on the root, so they lie where the root lies, and the body bends over them from the ankles.
const { sin, cos, max, min } = Math,
  TAU = Math.PI * 2;

/** Both feet stay where the bindings are. lean: the whole body forward from the ankles; thigh: forward; knee: how far it is bent. */
export function plant(b, lean, thigh, knee, wide = 0.05) {
  const y = -0.085 * cos(thigh) - 0.101 * cos(knee - thigh),
    z = 0.085 * sin(thigh) - 0.101 * sin(knee - thigh);
  b.hips.rx = lean;
  b.hips.y = -(y * cos(lean) - z * sin(lean)) - 0.186;
  b.hips.z = -(y * sin(lean) + z * cos(lean));
  for (const [l, s, q] of [
    [b.legL, b.shinL, 1],
    [b.legR, b.shinR, -1],
  ]) {
    l.rx = -thigh;
    l.rz = q * wide;
    s.rx = knee;
  }
}
/** On the beam. tilt: how steep it is there; t: seconds. o.rock 0..1: he makes up his mind */
export function perch(b, t, { tilt = 0.7, rock = 0 } = {}) {
  const s = rock * sin(t * 6.5);
  plant(b, -tilt - 0.06 + 0.16 * s, 1.42, 1.5, 0.09);
  for (const q of [-1, 1]) arm(b, q, 0.24, -0.32 - 0.1 * s, 0.1);
  b.chest.rx = 0.22 + 0.2 * s;
  b.head.rx = 0.1 - 0.16 * s;
  b.head.ry = (1 - rock) * 0.3 * sin(t * 0.7);
}
/** Down the run in a crouch, arms back. u 0..1: how deep */
export function tuck(b, u, { t = 0 } = {}) {
  const j = 0.012 * sin(t * 41);
  plant(b, lerp(-0.4, 0.12, u), lerp(1.2, 1.3, u) + j, lerp(1.35, 1.72, u) + j * 2);
  b.chest.rx = lerp(0.3, 0.92, u);
  b.head.rx = -lerp(0.1, 0.72, u);
  for (const q of [-1, 1]) arm(b, q, 0.1, lerp(-0.2, -0.12, u), 0.04);
}
/** As those fly who have done it since they were six: flat over the skis, hands at the sides. u 0..1..: how far they have opened up */
export function fly(b, u, { t = 0 } = {}) {
  plant(b, lerp(0.12, 0.98, u), lerp(1.3, 0.06, u), lerp(1.7, 0.05, u), 0.03);
  b.chest.rx = lerp(0.9, 0.12, u);
  b.head.rx = lerp(-0.7, -0.62, u);
  for (const q of [-1, 1]) arm(b, q, 0.16 + 0.04 * sin(t * 3.3 + q), -0.08, 0.05);
}
/** As he flies: upright, on nothing, rowing the air with both arms. u: how far he has opened up */
export function row(b, u, { t = 0 } = {}) {
  const a = t * TAU * 1.55;
  plant(
    b,
    lerp(0.12, 0.3 + 0.1 * sin(t * 4.3), u),
    lerp(1.3, 0.42 + 0.22 * sin(t * 6.1), u),
    lerp(1.7, 0.62 + 0.26 * sin(t * 6.1 + 1), u),
    0.12,
  );
  b.root.rz = 0.13 * u * sin(t * 3.7);
  b.chest.rx = lerp(0.9, 0.12, u);
  b.chest.rz = 0.1 * u * sin(t * 5.3);
  b.head.rx = lerp(-0.7, -0.22, u);
  for (const q of [-1, 1]) {
    const c = a + (q > 0 ? 0 : 0.55);
    arm(b, q, lerp(0.1, 1.35 + 0.75 * sin(c), u), lerp(-0.1, 0.15 + 0.95 * cos(c), u), 0.18 + 0.2 * max(0, cos(c)) * u);
  }
}
/** Down on both feet. u: 0 the moment itself .. 1 upright again; o.wild: arms still looking for something to hold on to */
export function land(b, u, { t = 0, wild = 0 } = {}) {
  const deep = u < 0.12 ? smoothstep(0, 0.12, u) : 1 - smoothstep(0.3, 1, u);
  plant(b, 0.12 + 0.1 * wild * sin(t * 9), lerp(0.2, 1.4, deep), lerp(0.28, 1.9, deep), 0.1);
  b.root.rz = 0.1 * wild * sin(t * 6.1);
  b.chest.rx = 0.5 * deep + 0.06;
  b.head.rx = -0.4 * deep - 0.05;
  for (const q of [-1, 1])
    arm(b, q, lerp(0.35, 1.45, max(deep, wild)) + 0.6 * wild * sin(t * 11 + q), 0.15 + 0.6 * wild * cos(t * 11 + q), 0.12);
}
/** Both arms up, on skis: that was me. */
export function hurrah(b, t, { k = 1, seed = 0 } = {}) {
  const u = Math.abs(sin(t * 4.4 + seed * 9)) * k;
  plant(b, 0, 0.16 + 0.42 * (1 - u) * k, 0.2 + 0.66 * (1 - u) * k, 0.07);
  for (const q of [-1, 1]) arm(b, q, lerp(0.3, 2.5 + 0.22 * u, k), 0.1, 0.25);
  b.head.rx = -0.16 * k;
  b.root.y = 0.028 * u * k;
}
/** Up there, waiting for one's turn: from one foot to the other, and a look down that hill. */
export function wait(b, t) {
  const s = sin(t * 1.9) * sin(t * 0.37);
  plant(b, 0, 0.14, 0.2, 0.05);
  b.hips.x = 0.007 * s;
  b.chest.y = 0.0012 * sin(t * 1.7);
  b.head.rx = 0.16 + 0.12 * sin(t * 0.43);
  b.head.ry = 0.4 * sin(t * 0.31) * sin(t * 0.77 + 1);
  for (const q of [-1, 1]) arm(b, q, 0.2, 0.3 + 0.04 * sin(t * 2 + q), 1.15);
}
/** He takes his mitten to the glasses, first the one side, then the other. u 0..1 */
export function wipe(b, u, { t = 0 } = {}) {
  wait(b, t * 0.2);
  const on = smoothstep(0, 0.14, u) * smoothstep(1, 0.86, u),
    side = smoothstep(0.44, 0.56, u) * 2 - 1,
    c = u * TAU * 7;
  arm(
    b,
    -1,
    lerp(0.2, -0.14 - 0.06 * side + 0.05 * sin(c), on),
    lerp(0.3, 1.4 + 0.05 * cos(c), on),
    lerp(1.15, 1.98 + 0.07 * cos(c), on),
    -0.42 * on,
  );
  b.head.rx = 0.1 - 0.06 * on;
  b.head.ry = -0.12 * side * on;
}
/** All right then: a thumb up. u 0..1 */
export function ready(b, u, { t = 0 } = {}) {
  wait(b, t * 0.2);
  const on = smoothstep(0, 0.25, u) * smoothstep(1, 0.8, u);
  arm(b, -1, lerp(0.2, 0.42, on), lerp(0.3, 1.35, on), lerp(1.15, 0.75 + 0.1 * sin(u * 25) * on, on));
  b.head.rx = 0.1 - 0.2 * on;
  b.head.ry = -0.35 * on;
}
/** From the deck over on to the beam. u 0..1 */
export function hop(b, u, { tilt = 0.7 } = {}) {
  const q = smoothstep(0.45, 1, u);
  plant(
    b,
    -tilt * q,
    lerp(0.2 + 0.7 * sin(min(1, u * 2.2) * Math.PI), 1.42, q),
    lerp(0.3 + 0.9 * sin(min(1, u * 2.2) * Math.PI), 1.5, q),
    0.08,
  );
  for (const s of [-1, 1]) arm(b, s, lerp(1.2 * sin(u * Math.PI) + 0.2, 0.24, q), lerp(0.2, -0.3, q), 0.2);
  b.chest.rx = 0.15;
}
/** Somebody in the snow at the side of the hill. o.turn, o.up: where the jumper is, from here; o.joy 0..1 */
export function watch(b, t, { seed = 0, turn = 0, up = 0, joy = 0 } = {}) {
  MOVES.stand(b, t, { seed });
  if (joy > 0.02) {
    const u = Math.abs(sin(t * (3.9 + seed) + seed * 11)),
      k = clamp(joy);
    for (const q of [-1, 1]) arm(b, q, lerp(0.13, 2.5 + 0.25 * u, k), 0.12, 0.3);
    b.root.y = 0.032 * u * k;
  }
  b.head.ry = clamp(turn, -1.05, 1.05);
  b.chest.ry = 0.35 * clamp(turn, -1, 1);
  b.head.rx = -clamp(up, -0.3, 0.75);
}
