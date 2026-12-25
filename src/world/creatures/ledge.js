// The ledge in the foothills, up behind the wheel. It has the last of the evening sun, a view over the whole plaza and a very good echo, and on the night that is
// theirs three coyotes sit on it and sing (coyotes.system.js).
//
// It is a shoulder of the mountain itself: made of the mountain's own stone (land/peaks/surface.js), which draws its beds by the place in the world, so they run on
// through it. The wall below follows them: every bed stands out a little farther than the one above, broken into blocks, with snow on the step.
import { BufferAttribute, BufferGeometry, Mesh } from 'three';
import { LAYER } from '../../core/layers.js';
import { R_IN } from '../../core/layout.js';
import { clamp, lerp, makeRng, noise3, smoothstep } from '../../core/random.js';

const { abs, atan2, ceil, cos, hypot, max, min, sin, sqrt } = Math;
/** Its middle, and how high its top lies. */
export const LEDGE = { x: -8.12, z: -2.88, y: -1.04 };
const DEEP = 0.042, //         the snow on it
  RIM = [
    // seen from above, from the back round the front to the back again
    [-0.5, -0.36],
    [-0.6, -0.06],
    [-0.51, 0.17],
    [-0.29, 0.27],
    [-0.03, 0.23],
    [0.2, 0.31],
    [0.47, 0.24],
    [0.67, 0.1],
    [0.72, -0.12],
    [0.62, -0.36],
  ],
  LIE = [0.59, -0.32], //      how the beds rise here, to the right and to the front: as in the mountain (DIP in land/peaks/sculpt.js)
  BEDS = [0.3, 0.1, -0.07, -0.3, -0.44, -0.72, -0.9, -1.2, -1.5], // where each of them ends below, over the middle
  OUT = [0, 0.035, 0.05, 0.1, 0.125, 0.19, 0.215, 0.29, 0.36], //    and how far it stands out
  ROCK = 1,
  SNOW = -0.14; //             what the mountain's material makes of a place: `vCut` there
/** It runs out to both sides; whoever comes late sits a little lower. */
const top = (u, v) =>
  -0.09 * smoothstep(0.12, 0.45, u) -
  0.16 * smoothstep(-0.4, -0.72, u) -
  0.12 * smoothstep(0.55, 0.85, u) -
  0.03 * smoothstep(0.1, 0.35, v);

/** How far it reaches in a direction (0 to the front, growing to the right). */
function rim(a) {
  const x = sin(a),
    z = cos(a);
  for (let i = 0; i < RIM.length; i++) {
    const [ax, az] = RIM[i],
      [bx, bz] = RIM[(i + 1) % RIM.length],
      ex = bx - ax,
      ez = bz - az,
      det = x * ez - z * ex,
      r = (ax * ez - az * ex) / det,
      t = (ax * z - az * x) / det;
    if (r > 0 && t >= 0 && t <= 1) return r;
  }
  return 0;
}
/** How low bed k ends at a place. */
const end = (k, u, v) => BEDS[k] + LIE[0] * u + LIE[1] * v + 0.05 * (noise3(u * 2.5 + 4, BEDS[k] * 3, v * 2.5) - 0.5);
/** The bed that the top is cut from there; none of those above it is left. */
const cutFrom = (u, v) => BEDS.findIndex((_, k) => end(k, u, v) < top(u, v) - 0.05);
/** How far bed k stands out in a direction: a cliff in front, a ridge to the left and to the right. */
const stands = (k, dx) => OUT[k] * (1 + (dx < 0 ? 1.9 : 1.1) * smoothstep(0.35, 1, abs(dx)));

/** How high its snow lies at a place in the world; -9 beside it. */
export function onLedge(x, z) {
  const u = x - LEDGE.x,
    v = z - LEDGE.z,
    far = hypot(u, v);
  if (far > 1.1) return -9;
  const a = atan2(u, v),
    R = rim(a),
    lip = R + stands(cutFrom(sin(a) * R, cos(a) * R), sin(a));
  return far < lip - 0.03 ? LEDGE.y + top(u, v) + 0.9 * DEEP : -9;
}

/** The body as rows from its middle over the edge and down into the ground, one column after the other along the rim. */
function build(terrain, fine) {
  const r = makeRng('ledge'),
    line = []; // the columns: [u, v, which block]
  let block = 0,
    gap = 0.12;
  for (let i = 0; i + 1 < RIM.length; i++) {
    const [ax, az] = RIM[i],
      [bx, bz] = RIM[i + 1],
      long = hypot(bx - ax, bz - az),
      n = fine ? ceil(long / 0.042) : 2;
    for (let k = 0; k < n; k++) {
      const t = k / n;
      gap -= long / n;
      if (gap < 0 && fine) {
        // an upright joint: two columns close together, and the next block
        const e = 0.007 / long;
        line.push([lerp(ax, bx, t - e), lerp(az, bz, t - e), block++]);
        line.push([lerp(ax, bx, t + e), lerp(az, bz, t + e), block]);
        gap = r.range(0.09, 0.26);
      } else line.push([lerp(ax, bx, t), lerp(az, bz, t), block]);
    }
  }
  line.push([...RIM.at(-1), block]);
  const stray = Array.from({ length: (block + 1) * BEDS.length }, () => (fine ? r.range(-0.045, 0.035) : 0)),
    cap = fine ? [0, 0.3, 0.58, 0.8, 0.93, 1] : [0, 0.7, 1],
    pos = [],
    cut = [],
    under = [];
  let rows = 0;
  for (const [u, v, b] of line) {
    const R = hypot(u, v),
      dx = u / R,
      dz = v / R,
      ends = BEDS.map((_, k) => end(k, u, v)),
      reach = BEDS.map((_, k) => R + stands(k, dx) + stray[b * BEDS.length + k]),
      first = cutFrom(u, v),
      level = top(dx * reach[first], dz * reach[first]),
      from = pos.length;
    const add = (q, y, kind) => {
      let x = LEDGE.x + dx * q,
        z = LEDGE.z + dz * q;
      const glass = min(1, sqrt((R_IN - 0.03) ** 2 - (LEDGE.y + y) ** 2) / hypot(x, z)); // it ends there, like the mountain
      x *= glass;
      z *= glass;
      pos.push(x, LEDGE.y + y, z);
      cut.push(0, kind);
      under.push(LEDGE.y + y < terrain.heightAt(x, z) - 0.03);
    };
    for (const s of cap) {
      const q = s * reach[first],
        x = dx * q,
        z = dz * q;
      add(q, top(x, z) + DEEP * (1 - s ** 8 * 0.75) * (0.8 + 0.4 * noise3(x * 6, 3, z * 6)), SNOW);
    }
    for (let k = 0; k < BEDS.length; k++) {
      const q = reach[max(k, first)],
        above = k <= first ? level : ends[k - 1],
        below = k < first ? level : min(ends[k], level - 0.02),
        next = k < first ? q : (reach[k + 1] ?? q),
        wide = next - q,
        held = smoothstep(0.35, 0.6, noise3(u * 5 + 3, k * 3.1, v * 5)), // here the wind has left some of it, and there none
        deep = min(0.045, 0.55 * max(0, wide)) * held,
        lies = deep > 0.008 ? SNOW : ROCK,
        rough = (y) => (fine ? 0.03 * (noise3((LEDGE.x + dx * q) * 9, y * 13, (LEDGE.z + dz * q) * 9) - 0.5) : 0),
        thin = k < first ? 0 : min(0.014, 0.3 * (above - below));
      add(q + 0.3 * thin, above - thin, ROCK);
      if (fine) for (const t of [0.35, 0.72]) add(q + (k < first ? 0 : rough(lerp(above, below, t))), lerp(above, below, t), ROCK);
      add(q, below + deep + thin, ROCK);
      add(q + 0.2 * deep, below + deep, lies);
      add(next - 0.2 * deep, below + 0.45 * deep, lies);
    }
    rows = (pos.length - from) / 3;
  }
  const n = pos.length / 3,
    nor = new Float32Array(n * 3),
    index = [];
  const face = (a, b, c) => {
    if (under[a] && under[b] && under[c]) return;
    const [ux, uy, uz, vx, vy, vz] = [b, c].flatMap((q) => [0, 1, 2].map((e) => pos[q * 3 + e] - pos[a * 3 + e])),
      N = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (hypot(...N) < 1e-8) return;
    index.push(a, b, c);
    for (const q of [a, b, c]) for (let e = 0; e < 3; e++) nor[q * 3 + e] += N[e];
  };
  for (let i = 0; i + 1 < line.length; i++)
    for (let j = 0; j + 1 < rows; j++) {
      const a = i * rows + j,
        b = a + rows;
      face(a, a + 1, b);
      face(b, a + 1, b + 1);
    }
  for (let i = 0; i < n; i++) {
    const l = hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1;
    for (let e = 0; e < 3; e++) nor[i * 3 + e] /= l;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('aFoot', new BufferAttribute(Float32Array.from(cut), 2));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

export class Ledge {
  constructor(ctx) {
    this.ctx = ctx;
    const stone = ctx.scene.getObjectByName('rockies')?.material;
    if (!stone) return; // no mountains, no ledge
    this.geos = [build(ctx.terrain, false), build(ctx.terrain, true)];
    const m = (this.mesh = new Mesh(this.geos[0], stone));
    m.name = 'ledge';
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.layers.enable(LAYER.SOLID);
    ctx.scene.add(m);
  }
  update() {
    const { mesh, geos, ctx } = this;
    if (!mesh) return;
    const { x, y, z } = ctx.camera.position,
      g = geos[hypot(x - LEDGE.x, y - LEDGE.y, z - LEDGE.z) < (mesh.geometry === geos[1] ? 11 : 10) ? 1 : 0];
    if (mesh.geometry !== g) mesh.geometry = g;
  }
  dispose() {
    this.mesh?.removeFromParent();
    for (const g of this.geos ?? []) g.dispose();
  }
}
