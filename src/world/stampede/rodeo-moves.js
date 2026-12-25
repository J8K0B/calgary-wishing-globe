import { TAU, lerp, smoothstep } from '../../core/random.js';
import { BONES, MOVES, joints } from '../people/moves.js';

// What only the people of the rodeo do: riding a gallop, sitting a bronc, falling into soft snow, looking out of a barrel, leaning on a fence.
// Written like people/moves.js: a move(b, t, o) puts angles into a set of joints.
const { sin, cos, max, abs } = Math,
  NAMES = Object.keys(BONES),
  A = joints(),
  B = joints();
const clean = (J) => {
  for (const n of NAMES) {
    const j = J[n];
    j.x = j.y = j.z = j.rx = j.ry = j.rz = 0;
  }
  return J;
};
/** One pose turns into another: k 0 is the first, 1 the second. Neither of them may use between() itself. */
export function between(b, first, second, k) {
  if (k <= 0) return void first(b);
  if (k >= 1) return void second(b);
  first(clean(A));
  second(clean(B));
  for (const n of NAMES) {
    const j = b[n],
      p = A[n],
      q = B[n];
    j.x = lerp(p.x, q.x, k);
    j.y = lerp(p.y, q.y, k);
    j.z = lerp(p.z, q.z, k);
    j.rx = lerp(p.rx, q.rx, k);
    j.ry = lerp(p.ry, q.ry, k);
    j.rz = lerp(p.rz, q.rz, k);
  }
}
const arm = (b, side, out, fwd, bend = 0.15) => {
  const s = side === 'L' ? 1 : -1;
  b[`arm${side}`].rz = s * out;
  b[`arm${side}`].rx = -fwd;
  b[`arm${side}`].ry = 0;
  b[`fore${side}`].rx = -bend;
  b[`fore${side}`].rz = 0;
};
const legs = (b, fwd, bend, out = 0.08) => {
  for (const [s, c] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    // prettier-ignore
    b[`leg${c}`].rx = -fwd;
    b[`leg${c}`].rz = s * out;
    b[`shin${c}`].rx = bend;
  }
};
export const bell = (x, a, b, c, d) => smoothstep(a, b, x) * (1 - smoothstep(c, d, x));

// ---- on a horse that runs ------------------------------------------------------------------------------------------------------------------
/** Out of the seat, over the neck, a loose rein. t: strides, k: 0 stands .. 1 as fast as it goes. */
export function gallops(b, t, k) {
  MOVES.ride(b, t, { k: 0.5 + k });
  b.hips.y += 0.012 * k;
  b.chest.rx += 0.42 * k;
  b.head.rx -= 0.34 * k;
  b.armL.rx = b.armR.rx = -0.75;
  b.foreL.rx = b.foreR.rx = -0.75 + 0.1 * k * sin(t * TAU);
}
/** The highest moment of a leap into the saddle: hands forward for the horn, legs wide. */
export function vault(b) {
  b.legL.rx = b.legR.rx = 0.25;
  b.legL.rz = 0.75;
  b.legR.rz = -0.75;
  b.shinL.rx = b.shinR.rx = 0.35;
  b.chest.rx = 0.35;
  b.head.rx = -0.2;
  arm(b, 'L', 0.35, 1.5, 0.3);
  arm(b, 'R', 0.35, 1.5, 0.3);
}

// ---- on a horse that would rather not --------------------------------------------------------------------------------------------------------
/** p: the moment of the jump, 0..1 (buck() in wagons-horse.js). k: how hard it is. wave: 0..1 the free hand goes up. nod: 0..1 the hat goes down: ready. */
export function aboard(b, t, { p = 0, k = 0, twist = 1, wave = 0, nod = 0, seed = 0 } = {}) {
  const up = bell(p, 0, 0.2, 0.3, 0.46),
    kick = bell(p, 0.46, 0.6, 0.74, 0.97),
    drop = bell(p, 0.6, 0.78, 0.84, 1);
  MOVES.ride(b, 0, { k: 0 });
  b.chest.y = 0.0012 * sin(t * 1.7 + seed);
  // up goes the forehand and he comes over the neck. Then the hind legs fly, he lies back, and his boots go forward
  b.chest.rx = 0.12 + k * (0.34 * up - 0.5 * kick) + 0.12 * nod;
  b.hips.rx = k * (0.16 * up - 0.24 * kick);
  b.hips.y += k * (0.004 + 0.026 * drop);
  b.chest.rz = -0.16 * twist * kick * k;
  for (const c of ['L', 'R']) {
    b[`leg${c}`].rx = -0.85 - k * (0.42 * kick - 0.3 * up);
    b[`shin${c}`].rx = 1.0 + k * (0.45 * up - 0.55 * kick);
  }
  // one hand has the rein, the other one belongs to the air
  arm(b, 'L', 0.1, 0.75, 0.75);
  arm(
    b,
    'R',
    lerp(0.16, 2.05 + 0.3 * k * sin(p * TAU + 0.6), wave),
    lerp(0.55, 0.25 + 0.5 * k * (kick - up), wave),
    lerp(0.7, 0.45 + 0.25 * k * up, wave),
  );
  b.head.rx = 0.1 - 0.45 * b.chest.rx + 0.5 * nod;
  b.head.ry = 0.14 * twist * k * kick;
}
/** On the way down: he has time to think about it. s: 0..1 */
export function tumble(b, s) {
  legs(b, 0.9 + 0.5 * sin(s * 5), 0.6 + 0.3 * cos(s * 7), 0.4);
  b.legR.rx += 0.5 * sin(s * 6);
  arm(b, 'L', 1.9 + 0.5 * sin(s * 9), 0.2, 0.3);
  arm(b, 'R', 2.2 - 0.5 * sin(s * 9), 0.2, 0.3);
  b.chest.rx = -0.15;
}
/** Sitting in the snow with both legs out before him. wave: 0..1, daze: 0..1 the head goes round */
export function seated(b, t, { wave = 0, daze = 0 } = {}) {
  b.hips.y = -0.148;
  legs(b, 1.42, 0.22, 0.24);
  b.chest.rx = 0.12 - 0.3 * daze;
  arm(b, 'L', 0.42, -0.45, 0.1);
  arm(b, 'R', lerp(0.42, 2.45, wave), lerp(-0.45, 0.1, wave), lerp(0.1, 0.35, wave));
  b.foreR.rz = 0.5 * sin(t * 6.5) * wave;
  b.head.rz = 0.22 * daze * sin(t * 7);
  b.head.rx = 0.16 * daze * cos(t * 7);
}
/** He takes a bow, hat in hand. k: 0..1 how deep. */
export function bows(b, t, k, wave = 0) {
  MOVES.stand(b, t, {});
  b.chest.rx = 0.95 * k;
  b.head.rx = 0.25 * k;
  arm(b, 'L', 0.2 + 0.5 * k, -0.3 * k, 0.2);
  arm(b, 'R', lerp(0.25 + 0.4 * k, 2.6, wave), lerp(0.5 * k, 0.05, wave), lerp(0.4 + 1.1 * k, 0.25, wave));
  b.foreR.rz = 0.45 * sin(t * 6) * wave;
}

// ---- those who watch ---------------------------------------------------------------------------------------------------------------------------
/** On a bench under a blanket. joy: 0..1 arms in the air. look: where the head turns. clap: 0..1. h: the seat */
export function watches(b, t, { seed = 0, joy = 0, look = 0, clap = 0, h = 0.1 } = {}) {
  MOVES.sit(b, t, { seed, h });
  const u = 0.2 * abs(sin(t * 8 + seed * 5));
  if (clap > 0) for (const s of ['L', 'R']) { b[`arm${s}`].rz = lerp(b[`arm${s}`].rz, (s === 'L' ? 1 : -1) * (u - 0.1), clap); b[`arm${s}`].rx = lerp(b[`arm${s}`].rx, -0.9, clap); b[`arm${s}`].ry = (s === 'L' ? -0.5 : 0.5) * clap; b[`fore${s}`].rx = lerp(b[`fore${s}`].rx, -1, clap); } // prettier-ignore
  if (joy > 0) {
    const v = 0.22 * sin(t * 5.2 + seed * 9);
    for (const [c, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      // prettier-ignore
      b[`arm${c}`].rz = lerp(b[`arm${c}`].rz, s * (2.55 + s * v), joy);
      b[`arm${c}`].rx = lerp(b[`arm${c}`].rx, -0.12, joy);
      b[`arm${c}`].ry *= 1 - joy;
      b[`fore${c}`].rx = lerp(b[`fore${c}`].rx, -0.25, joy);
    }
    b.hips.y += 0.012 * joy * abs(sin(t * 5.2 + seed * 9));
  }
  b.head.ry = lerp(b.head.ry, look, 0.85);
  b.head.rx = -0.1 * joy;
}
/** Both elbows on the top rail and one boot on the lowest. */
export function leans(b, t, { seed = 0, look = 0, joy = 0 } = {}) {
  b.chest.y = 0.0012 * sin(t * 1.7 + seed * 9);
  b.hips.rx = 0.1;
  b.chest.rx = 0.3 - 0.35 * joy;
  b.head.rx = -0.24;
  b.head.ry = look;
  b.legL.rx = 0.04;
  b.legR.rx = -0.62;
  b.shinR.rx = 0.75;
  arm(b, 'L', 0.14, 0.95, 0.55);
  arm(b, 'R', lerp(0.14, 2.5, joy), lerp(0.95, 0.1, joy), 0.55);
  b.foreR.rz = 0.5 * sin(t * 6) * joy;
}
/** The man in the barrel. down: 0..1 only the hat is left. joy, look as above. shrug: 0..1 */
export function inBarrel(b, t, { down = 0, joy = 0, look = 0, shrug = 0 } = {}) {
  MOVES.stand(b, t, { seed: 0.4 });
  b.root.y = -0.225 * down + 0.03 * joy * abs(sin(t * 6));
  // hands on the rim
  const rim = 1 - max(joy, shrug, down);
  arm(b, 'L', lerp(0.35, 0.42, rim), lerp(0.2, 0.52, rim), lerp(0.3, 0.9, rim));
  arm(b, 'R', lerp(0.35, 0.42, rim), lerp(0.2, 0.52, rim), lerp(0.3, 0.9, rim));
  if (joy > 0 || shrug > 0)
    for (const [c, s] of [
      ['L', 1],
      ['R', -1],
    ]) {
      // prettier-ignore
      b[`arm${c}`].rz = lerp(b[`arm${c}`].rz, s * lerp(0.75, 2.6, joy), max(joy, shrug));
      b[`fore${c}`].rx = lerp(b[`fore${c}`].rx, lerp(-1.7, -0.3, joy), max(joy, shrug));
    }
  if (down > 0) for (const c of ['L', 'R']) { b[`arm${c}`].rz *= 1 - down; b[`arm${c}`].rx *= 1 - down; } // prettier-ignore
  b.head.ry = look * (1 - down);
  b.head.rz = 0.16 * shrug;
  b.chest.rz = 0.07 * sin(t * 1.3) * (1 - down);
}
/** At the microphone. talk: 0..1 */
export function speaks(b, t, { talk = 0, look = 0, seed = 0 } = {}) {
  MOVES.sit(b, t, { seed, h: 0.1 });
  b.chest.rx = 0.05 + 0.16 * talk;
  b.head.rx = 0.07 * sin(t * 5.1) * talk - 0.05;
  b.head.ry = look * 0.6;
  arm(b, 'L', 0.3 + 0.5 * talk * max(0, sin(t * 1.9)), 0.8 + 0.4 * talk * sin(t * 2.7), 0.9);
  arm(b, 'R', 0.12, 0.85, 1.15);
}
/** On the catwalk with the rope of the gate in both hands. pull: 0..1 */
export function pulls(b, t, { pull = 0, joy = 0, look = 0, seed = 0 } = {}) {
  MOVES.stand(b, t, { seed });
  b.chest.rx = lerp(0.12, -0.3, pull);
  b.hips.rx = -0.12 * pull;
  legs(b, 0.12 + 0.2 * pull, 0.2 + 0.3 * pull, 0.12);
  arm(b, 'L', lerp(0.08, 2.5, joy), lerp(1.0, 0.4, pull) * (1 - joy), lerp(0.4, 1.5, pull) * (1 - joy) + 0.3 * joy);
  arm(b, 'R', 0.08, lerp(0.85, 0.3, pull), lerp(0.55, 1.6, pull));
  b.head.rx = 0.2 - 0.15 * pull;
  b.head.ry = look * 0.7;
}
