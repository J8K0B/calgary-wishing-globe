import { clamp, lerp, smoothstep } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { arm, leg } from '../plaza/poses.js';
import { watch } from '../jump/poses.js';

// What four men do with a sled: they push it, sit in it, fall out of it, and walk it home.
const { sin, PI, abs, max } = Math;

/** At the fire: palms to the warmth, from one foot to the other, and now and then the hands get rubbed. o.look: to whom he talks */
export function fireside(b, t, { seed = 0, look = 0 } = {}) {
  const s = sin(t * 2.1 + seed * 9),
    step = max(0, sin(t * 0.23 + seed * 17)) ** 3,
    rub = smoothstep(0.55, 0.85, sin(t * 0.31 + seed * 31));
  leg(b, 1, 0.05 + 0.32 * step * max(0, s), 0.1 + 0.6 * step * max(0, s), 0.04);
  leg(b, -1, 0.05 + 0.32 * step * max(0, -s), 0.1 + 0.6 * step * max(0, -s), 0.04);
  b.hips.x = -0.006 * s * step;
  b.chest.rx = 0.16;
  b.chest.y = 0.0012 * sin(t * 1.7 + seed * 5);
  const r = 0.09 * sin(t * 13 + seed * 7) * rub;
  arm(b, 1, lerp(0.02, -0.12, rub), 1.12 + 0.05 * sin(t * 0.7 + seed) + r, lerp(0.32, 0.8, rub), -0.2);
  arm(b, -1, lerp(0.02, -0.12, rub), 1.12 + 0.05 * sin(t * 0.6 + seed * 3) - r, lerp(0.32, 0.8, rub), -0.2);
  b.head.rx = 0.14 - 0.1 * abs(look);
  b.head.ry = look;
}
/** Bent to the handle. rock -1..1: how far back or forward; side: his handle is at his right (1: he stands left of the sled), left (-1), or before him (0) */
export function hold(b, _, { rock = 0, side = 0 } = {}) {
  const f = 0.92 + 0.12 * rock;
  leg(b, 1, 0.75 + 0.2 * rock, 0.75);
  leg(b, -1, -0.35 + 0.2 * rock, 0.32);
  b.hips.y = -0.03;
  b.hips.z = 0.02 * rock;
  b.chest.rx = f;
  b.chest.ry = -0.22 * side;
  b.head.rx = -0.62;
  reach(b, f, side);
}
const reach = (b, f, side) => {
  if (side) {
    arm(b, -side, 0.24, f + 0.34, 0.1);
    arm(b, side, 0.1, f + 0.62, 0.15, -0.4);
  } else for (const s of [-1, 1]) arm(b, s, 0, f + 0.42, 0.12);
};
/** Pushing at a run. t: in steps */
export function shove(b, t, { side = 0 } = {}) {
  MOVES.run(b, t);
  b.hips.y -= 0.022;
  b.chest.rx = 0.95;
  b.chest.ry = -0.2 * side;
  b.head.rx = -0.68;
  reach(b, 0.95, side);
}
/** Over the side and in. u 0..1 */
export function vault(b, u) {
  const m = sin(u * PI);
  seat(b, 0, { duck: 0.25 * u });
  for (const s of [-1, 1]) {
    leg(b, s, lerp(0.6, 1.62, u), lerp(0.9, 0.3, u) + 0.7 * m, 0.1 + 0.3 * m);
    arm(b, s, 0.4 + 0.7 * m, lerp(1.2, 0.7, u), 0.4);
  }
  b.hips.y = lerp(-0.02, SIT, u);
}
const SIT = -0.158; // the hips are that much lower than those of somebody who stands
/** In the sled, one behind the other. duck 0..1: how small one makes oneself; o.shake: how hard it shakes */
export function seat(b, t, { duck = 0, shake = 0, seed = 0, look = 0 } = {}) {
  const j = shake * sin(t * 37 + seed * 20);
  b.hips.y = SIT + 0.002 * j;
  for (const s of [-1, 1]) {
    leg(b, s, 1.62, 0.28, 0.1);
    arm(b, s, 0.12, 0.62 + 0.5 * duck, 0.85 - 0.3 * duck);
  }
  b.chest.rx = lerp(0.12, 0.98, duck) + 0.03 * j;
  b.head.rx = lerp(-0.05, -0.42, duck);
  b.head.ry = look;
  b.head.rz = 0.09 * j;
}
/** Out of the sled that lies on its side: on all fours first, then a knee, then up. u 0..1 */
export function climb(b, u, { t = 0 } = {}) {
  const a = smoothstep(0, 0.3, u),
    up = smoothstep(0.42, 1, u);
  b.hips.y = lerp(lerp(SIT, -0.085, a), 0, up);
  b.hips.rx = lerp(0.1, 0, up);
  b.chest.rx = lerp(lerp(0.9, 1.25, a), 0.05, up);
  leg(b, 1, lerp(lerp(1.62, 1.25, a), 0.05, up), lerp(lerp(0.3, 1.5, a), 0.1, up), 0.06);
  leg(b, -1, lerp(lerp(1.62, 0.1, a), 0.02, up), lerp(lerp(0.3, 1.5, a), 0.1, up), 0.06);
  for (const s of [-1, 1]) arm(b, s, 0.15 + 0.25 * sin(up * PI), lerp(1.3, 0.1, up), 0.2 + 0.3 * sin(up * PI));
  b.head.rx = lerp(-0.7, 0, up);
  b.head.ry = 0.25 * sin(t * 5) * sin(up * PI);
}
/** All of me still there? He brushes the snow off his suit and looks at the others. */
export function dust(b, t, { seed = 0, look = 0 } = {}) {
  const c = sin(t * 9 + seed * 7);
  leg(b, 1, 0.08, 0.14, 0.05);
  leg(b, -1, 0.05, 0.1, 0.05);
  b.chest.rx = 0.34;
  arm(b, 1, 0.08, 0.62 + 0.22 * c, 0.35);
  arm(b, -1, 0.08, 0.62 - 0.22 * c, 0.35);
  b.head.rx = 0.15;
  b.head.ry = look;
}
/** They set it on its runners again. u 0..1 */
export function heave(b, u, { side = 0 } = {}) {
  const q = smoothstep(0.1, 0.8, u),
    s = sin(clamp(u * 1.25) * PI);
  leg(b, 1, lerp(0.95, 0.2, q), lerp(1.2, 0.2, q), 0.08);
  leg(b, -1, lerp(0.1, -0.1, q), lerp(0.7, 0.15, q), 0.08);
  b.hips.y = lerp(-0.055, 0, q);
  b.chest.rx = lerp(1.05, 0.55, q);
  b.chest.ry = 0.1 * side;
  for (const a of [-1, 1]) arm(b, a, 0.05, lerp(1.5, 1.25, q) + 0.12 * s, 0.15);
  b.head.rx = -0.4;
}
/** Beside the sled and across the line. t: in steps. o.side as above, k: how fast he goes, 0..1; o.wave 0..1; o.look; o.tall 0..1: how upright */
export function home(b, t, { side = 0, k = 1, wave = 0, look = 0, tall = 0.6, seed = 0 } = {}) {
  MOVES.walk(b, t, { k: 0.72 * k });
  const f = lerp(0.5, 0.06, tall),
    far = side || (seed > 0.5 ? 1 : -1);
  b.chest.rx = f;
  b.chest.ry *= 0.4;
  b.head.rx = -f * 0.7 - 0.08 * wave;
  b.head.ry = look;
  // one hand stays on the handle
  if (side) arm(b, -side, 0.17, f + 0.16, 0.06);
  else for (const s of [-1, 1]) arm(b, s, 0, f + 0.55, 0.12);
  if (wave > 0.01) {
    arm(b, far, lerp(side ? 0.12 : 0, 2.55 + 0.1 * sin(t * 9), wave), lerp(0.1, 0.12, wave), lerp(0.3, 0.35, wave));
    (far > 0 ? b.foreL : b.foreR).rz = 0.4 * wave * sin(t * 7 + seed * 5);
  }
}
/** The four side by side, arms round each other's shoulders. l, r: the arm on that side lies on a shoulder (1) or is in the air (0) */
export function proud(b, t, { l = 1, r = 1, k = 1, seed = 0, look = 0 } = {}) {
  const u = abs(sin(t * 3.6)) * k; // together, that is the idea of it
  leg(b, 1, 0.1 + 0.2 * (1 - u), 0.14 + 0.36 * (1 - u), 0.04);
  leg(b, -1, 0.1 + 0.2 * (1 - u), 0.14 + 0.36 * (1 - u), 0.04);
  b.root.y = 0.02 * u;
  b.hips.y = -0.012 * (1 - u) * k;
  arm(b, 1, lerp(2.5 + 0.15 * u, 1.42, l), lerp(0.12, -0.18, l), lerp(0.25, 0.3, l));
  arm(b, -1, lerp(2.5 + 0.15 * u, 1.42, r), lerp(0.12, -0.18, r), lerp(0.25, 0.3, r));
  b.chest.rz = 0.05 * sin(t * 1.8);
  b.head.rx = -0.12;
  b.head.ry = look + 0.12 * sin(t * 0.9 + seed * 9);
}
/** At the fence. As at the ski jump, and one more thing: o.gasp 0..1, both hands on the mouth. */
export function fence(b, t, o) {
  watch(b, t, o);
  const g = clamp(o.gasp ?? 0);
  if (g < 0.02) return;
  for (const s of [-1, 1]) {
    const a = s > 0 ? b.armL : b.armR,
      f = s > 0 ? b.foreL : b.foreR;
    a.rz = lerp(a.rz, s * 0.1, g);
    a.rx = lerp(a.rx, -1.05, g);
    a.ry = lerp(a.ry, -s * 0.35, g);
    f.rx = lerp(f.rx, -2.02, g);
  }
  b.chest.rx = 0.1 * g;
  b.root.y *= 1 - g;
}
