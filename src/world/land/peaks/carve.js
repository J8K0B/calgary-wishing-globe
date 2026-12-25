// From the worn mountains to everything the page needs: heights, two maps for the shader, and meshes. A generator; see carve.worker.js and rockies.system.js for its drivers.
import { DataUtils } from 'three';
import { R_IN, GROUND } from '../../../core/layout.js';
import { clamp, smoothstep } from '../../../core/random.js';
import { NA, NR, rowRadius, colAngle } from './grid.js';
import { sculpt, blur, stray, RUN, TALL } from './sculpt.js';
import { errors, extract } from './mesh.js';

const W = NA + 1,
  { hypot, max, sqrt } = Math;
/** What each mesh may be wrong by, in world units: at the foot of the wall, from the desk, in the mirror. */
export const TOLERANCE = [0.018, 0.05, 0.2];

export function* carve() {
  const { h, flow, stones, G } = yield* sculpt(),
    n = h.length,
    { da, dr } = G,
    CA = new Float32Array(W),
    SA = new Float32Array(W);
  for (let i = 0; i <= NA; i++) {
    CA[i] = Math.cos(colAngle(i));
    SA[i] = Math.sin(colAngle(i));
  }
  // ---- slopes, in the world's directions
  const gx = new Float32Array(n),
    gz = new Float32Array(n),
    gs = new Float32Array(n),
    gr = new Float32Array(n);
  for (let j = 0; j <= NR; j++) {
    const r = rowRadius(j),
      up = j < NR ? W : 0,
      down = j ? W : 0;
    for (let i = 0; i <= NA; i++) {
      const o = j * W + i,
        right = i < NA ? 1 : 0,
        left = i ? 1 : 0,
        a = (h[o + right] - h[o - left]) / ((right + left) * da * r),
        b = (h[o + up] - h[o - down]) / ((up + down) / W) / dr;
      gs[o] = a;
      gr[o] = b;
      gx[o] = a * CA[i] + b * SA[i];
      gz[o] = a * SA[i] - b * CA[i];
    }
  }
  // a ledge that runs aslant over the grid has teeth like a comb: a soft pass along the range, for the looks only
  for (const f of [gx, gz, gs])
    for (let j = 0; j <= NR; j++)
      for (let k = 0; k < 2; k++)
        for (let i = 1, o = j * W + 1, last = f[o - 1]; i < NA; i++, o++) {
          const y = f[o];
          f[o] = 0.5 * y + 0.25 * (last + f[o + 1]);
          last = y;
        }
  for (let o = 0; o < n; o++) gr[o] = gx[o] * SA[o % W] - gz[o] * CA[o % W];
  yield;
  // ---- gully or rib, at two sizes
  const tmp = new Float32Array(n),
    b1 = h.slice(),
    b2 = h.slice();
  blur(b1, tmp, G, 0.07);
  yield;
  blur(b2, tmp, G, 0.24);
  yield;
  // ---- how much of the sky each place sees, compared with a plain slope of the same tilt
  const open = new Float32Array(n),
    ways = [];
  for (let k = 0; k < 8; k++) {
    const c = Math.cos((k * Math.PI) / 4),
      s = Math.sin((k * Math.PI) / 4);
    ways.push([c, s, [0.05, 0.13, 0.3, 0.6].map((d) => [Math.round((c * d) / (da * RUN)), Math.round((s * d) / dr), d])]);
  }
  for (let j = 0; j <= NR; j++) {
    if (j % 32 === 31) yield;
    for (let i = 0; i <= NA; i++) {
      const o = j * W + i,
        y = h[o];
      let sky = 0,
        plain = 0;
      for (const [c, s, steps] of ways) {
        let t = max(0, gs[o] * c + gr[o] * s);
        plain += 1 - t / sqrt(1 + t * t);
        for (const [di, dj, d] of steps) {
          const i2 = i + di,
            j2 = j + dj;
          if (i2 < 0 || i2 > NA || j2 < 0 || j2 > NR) break;
          t = max(t, (h[j2 * W + i2] - y) / d);
        }
        sky += 1 - t / sqrt(1 + t * t);
      }
      open[o] = clamp(sky / plain);
    }
  }
  yield;
  // ---- the maps
  const relief = new Uint16Array(n * 4),
    kind = new Uint8Array(n * 4),
    half = DataUtils.toHalfFloat;
  for (let j = 0; j <= NR; j++) {
    if (j % 32 === 31) yield;
    const r = rowRadius(j);
    for (let i = 0; i <= NA; i++) {
      const o = j * W + i,
        q = o * 4,
        cav = clamp((h[o] - b1[o]) / 0.07, -1, 1) * 0.55 + clamp((h[o] - b2[o]) / 0.3, -1, 1) * 0.6;
      relief[q] = half(gx[o]);
      relief[q + 1] = half(gz[o]);
      relief[q + 2] = half(cav);
      relief[q + 3] = half(open[o]);
      // Snow stays where the slope of the flatter country (sculpt.js) allows it, longer in hollows. As a share, so that the small copies of the map know how white a whole wall is
      const slope = hypot(gs[o], gr[o]) / TALL;
      kind[q] = 255 * clamp(1.46 - slope - 0.3 * cav + 0.34 * smoothstep(0.02, 0.14, flow[o]) * smoothstep(2.6, 1.6, slope));
      kind[q + 1] = 255 * smoothstep(0.002, 0.03, stones[o]);
      kind[q + 2] = 255 * smoothstep(0.004, 0.16, flow[o]);
      kind[q + 3] = 255 * clamp((stray(colAngle(i) * RUN, r) + 0.12) / 0.24);
    }
  }
  yield;
  // ---- the meshes
  const E = yield* errors(h, gx, gz, (a, r, y) => {
    const shown = r < 7.8 ? 0.75 : r < RUN + 0.3 ? 1 : 0.4, // the backs are seen from behind the globe only
      cut = hypot(r, GROUND + y) > R_IN + 0.25 ? 0.1 : 1; //  what lies beyond the glass
    return shown * cut * (y < 0.02 ? 0.2 : 1);
  });
  const meshes = [];
  for (const tol of TOLERANCE) {
    yield;
    meshes.push(extract(E, tol, (o) => h[o] > 0.004));
  }
  return { h, relief, kind, meshes };
}
