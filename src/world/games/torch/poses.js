import { clamp, lerp, smoothstep } from '../../../core/random.js';
import { MOVES } from '../../people/moves.js';
import { arm, leg } from '../plaza/poses.js';

// What one does with a torch in the right hand: run, wait for the next minute, and hold it to the next bowl.
const { sin, max, abs, PI } = Math,
  TAU = PI * 2;
/** u: 0 beside the shoulder .. 1 as high as it goes */
export const bear = (b, u = 0, sway = 0) => arm(b, -1, lerp(0.22, 0.34, u), lerp(0.52, 2.0, u) + sway, lerp(1.5, 0.35, u), -0.12);

/** t: in steps of two */
export function jog(b, t, { up = 0.2 } = {}) {
  MOVES.run(b, t);
  b.chest.rx = 0.12;
  b.chest.ry = 0.1 * sin(t * TAU);
  b.head.rx = -0.06;
  bear(b, up, 0.05 * sin(t * TAU * 2));
}
/** On the spot, knees up. One gets cold in a minute. */
export function spot(b, t, { k = 1 } = {}) {
  const s = sin(t * TAU * 2.1);
  leg(b, 1, 0.08 + 0.95 * max(0, s) * k, 0.12 + 1.35 * max(0, s) * k);
  leg(b, -1, 0.08 + 0.95 * max(0, -s) * k, 0.12 + 1.35 * max(0, -s) * k);
  b.hips.y = 0.012 * abs(s) * k - 0.002;
  arm(b, 1, 0.18, 0.2 - 0.6 * s * k, 1.45);
  bear(b, 0.05, 0.04 * s);
  b.chest.ry = 0.08 * s;
  b.head.rx = -0.04;
}
function wait(b, t, { look = 0, seed = 0 } = {}) {
  MOVES.stand(b, t, { seed });
  b.hips.x = 0.006 * sin(t * 0.7);
  bear(b, 0.03 + 0.03 * sin(t * 0.9));
  b.head.ry = look;
  b.chest.ry = 0.25 * look;
}
/** He looks along the walk, and up at the flame. */
export function gaze(b, t) {
  wait(b, t, { look: 0.95 * sin(t * 0.62) });
  b.head.rx = -0.1 - 0.16 * max(0, sin(t * 0.31));
}
/** Is it time? He pushes his cuff back, and holds the watch to his ear. */
export function time(b, t) {
  wait(b, t);
  const ear = smoothstep(2.6, 3.1, t % 6.4) * smoothstep(5.0, 4.5, t % 6.4);
  arm(b, 1, lerp(-0.12, 0.5, ear), lerp(1.0, 1.35, ear), lerp(1.55, 2.25, ear), -0.55);
  b.head.rx = lerp(0.36, 0.02, ear);
  b.head.ry = lerp(0.24, 0.12, ear);
  b.head.rz = -0.2 * ear;
}
export function hello(b, t, { look = 0 } = {}) {
  wait(b, t, { look });
  arm(b, 1, 2.45, 0.1, 0.35);
  b.foreL.rz = -0.45 * sin(t * 6.2);
  bear(b, 0.16);
}
/** The free hand over the fire that burns already. */
export function warm(b, t) {
  wait(b, t);
  arm(b, 1, -0.08, 1.18 + 0.05 * sin(t * 1.3), 0.25, 0.1);
  b.foreL.rz = 0.12 * sin(t * 2.2);
  b.chest.rx = 0.1;
  b.head.rx = 0.12;
}
/** A runner's muscles must not get cold. */
export function stretch(b, t) {
  const u = 0.5 + 0.5 * sin(t * 2.4);
  leg(b, 1, 0.98 + 0.1 * u, 0.98 + 0.12 * u);
  leg(b, -1, -0.62 - 0.05 * u, 0.16);
  b.hips.y = -0.052 - 0.01 * u;
  b.chest.rx = 0.06;
  arm(b, 1, 0.42, 0.42, 1.0, 0.5);
  bear(b, 0.24);
  b.head.rx = -0.05;
}
/** To the bowl before him. u 0..1 */
export function light(b, t, { u = 1 } = {}) {
  wait(b, t);
  arm(b, -1, lerp(0.2, -0.06, u), lerp(0.55, 1.0, u), lerp(1.45, 0.3, u), -0.1);
  leg(b, 1, 0.24 * u, 0.2 * u);
  leg(b, -1, -0.12 * u, 0.06);
  b.hips.y = -0.004 * u;
  b.chest.rx = 0.14 * u;
  b.chest.ry = 0.25 * u;
  b.head.rx = 0.1 * u;
}
/** It burns, and they all burn. k: how glad he is */
export function hurrah(b, t, { k = 1 } = {}) {
  const u = abs(sin(t * 4.1)) * clamp(k);
  leg(b, 1, 0.12, 0.26 * (1 - u));
  leg(b, -1, 0.12, 0.26 * (1 - u));
  b.root.y = 0.028 * u;
  bear(b, lerp(0.3, 1, k), 0.05 * u);
  arm(b, 1, lerp(0.2, 2.5 + 0.2 * u, k), 0.12, 0.3);
  b.head.rx = -0.16 * k;
}

const KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz'];
/** Lets one move pass over into the next: every joint follows a little late. */
export class Ease {
  constructor(names) {
    this.names = names;
    this.v = new Float64Array(names.length * 6);
    this.fresh = true;
  }
  /** k 0..1: how far it goes in this frame */
  through(b, k) {
    const { v, names } = this;
    let i = 0;
    if (this.fresh) k = 1;
    for (const n of names) {
      const j = b[n];
      for (const q of KEYS) {
        j[q] = v[i] += (j[q] - v[i]) * k;
        i++;
      }
    }
    this.fresh = false;
  }
}
