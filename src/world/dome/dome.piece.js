// The Saddledome from outside.
import { DOME, GROUND, rimAt, saddleAt } from '../../core/layout.js';

const { sin, cos } = Math;
/** From world to the frame of the piece. */
const local = ([x, y, z]) => {
  const dx = x - DOME.x,
    dz = z - DOME.z,
    c = cos(DOME.h),
    s = sin(DOME.h);
  return [dx * c - dz * s, y - GROUND, dx * s + dz * c];
};
const TAU = Math.PI * 2;

export default {
  id: 'dome',
  anchor: { x: DOME.x, z: DOME.z, h: DOME.h, y: GROUND },
  lod: [3, 12],
  static(k) {
    const n = [48, 96, 160][k.d],
      ring = (a, out = 0) => local(rimAt(a, out));
    // the concourse: glass at the foot
    k.sheet(
      (u, v) => {
        const a = u * TAU;
        return [sin(a) * DOME.foot, v * 0.42, cos(a) * DOME.foot];
      },
      n,
      1,
      { kind: 'window', color: 'window', snow: 0 },
    );
    // the wall leans out to the ring beam
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          [x, y, z] = ring(a, -0.08),
          t = 1 - (1 - v) ** 1.4;
        return [sin(a) * DOME.foot * (1 - t) + x * t, 0.42 + (y - 0.42) * v, cos(a) * DOME.foot * (1 - t) + z * t];
      },
      n,
      [2, 6, 12][k.d],
      { kind: 'concrete', color: 'concrete', grain: 'v' },
    );
    // the ring beam and its red band
    k.tube(
      Array.from({ length: n + 1 }, (_, i) => ring((i / n) * TAU)),
      0.085,
      { kind: 'paint', color: 'signal', seg: [6, 8, 12][k.d], snow: 0.5 },
    );
    // the saddle
    const m = [20, 40, 64][k.d];
    k.sheet(
      (u, v) => {
        const a = -u * TAU,
          r = v * (DOME.r - 0.03),
          x = sin(a) * r,
          z = cos(a) * r,
          c = cos(DOME.h),
          s = sin(DOME.h);
        return [x, saddleAt(DOME.x + x * c + z * s, DOME.z - x * s + z * c), z];
      },
      n,
      m >> 1,
      { kind: 'plaster', color: 'roof' },
    );
  },
  setup(ctx, h) {
    h.solid({ type: 'cyl', at: [0, 0, 0], r: DOME.r, h0: 0, h1: DOME.mid });
    h.touch({
      id: 'dome',
      name: 'The Saddledome',
      meaning: 'Home of the Flames, host of 1988, and the roof everybody here can draw.',
      at: [0, DOME.mid, 0],
      r: 2.2,
      order: 1,
      focus: { dist: 9, az: 0.1, el: 0.35 },
    });
  },
};
