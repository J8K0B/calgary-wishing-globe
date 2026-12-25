// The snow field as a mesh: points spread by need (fine along the path and the shore, coarse in the open), joined by
// Delaunay, and a skirt of snow packed against the glass.
import { BufferGeometry, BufferAttribute } from 'three';
import { ANCHORS, DOME, GROUND, GROUND_R, R_IN, RING, SPRUCES, POPLARS, WATER } from '../../../core/layout.js';
import { rng, noise3, fbm3, clamp, lerp, smoothstep } from '../../../core/random.js';
import { riverField, landHeight } from '../heightfield.js';
import { delaunay } from './delaunay.js';
import { Walk, HALF, KERB, WELLS, trodden } from './path.js';
import { WINDOW } from '../river/ice.js';

export const FLOOR = -4; // the skirt ends here, well inside the base
const { sqrt, abs, sin, cos, max, min, floor, hypot, atan2, PI } = Math;
const PLAZA = RING.r + RING.half; // the swept ground round the Dome
/** Distance to the middle of the Dome. */
const dome = (x, z) => hypot(x - DOME.x, z - DOME.z);

/**
 * What the mesh adds to terrain.heightAt: the bed under the paving, snow banks, trodden troughs, a lip where snow climbs the glass.
 * Things stand at heightAt, so this stays small wherever something stands.
 */
export function makeRelief(path) {
  return (x, z) => {
    let y = 0;
    const clear = smoothstep(DOME.foot + 0.06, DOME.foot + 0.3, dome(x, z)); // nothing is heaped up against the building, and nothing comes through its floor
    if (clear <= 0) return 0;
    const way = path.locate(x, z, 1.25);
    if (way) {
      const a = abs(way.w),
        on = 1 - smoothstep(KERB - 0.01, KERB + 0.045, a);
      if (on > 0) {
        // the bed of the paving lies below the stones, on every tread of the steps
        const bed = min(path.level(way.s - 0.045), path.level(way.s + 0.045), path.slope(way.s) + 0.03) - 0.015;
        y = lerp(0, bed - path.slope(way.s), on);
      }
      const bank = smoothstep(KERB, KERB + 0.15, a) * (1 - smoothstep(KERB + 0.17, KERB + 0.52, a));
      if (bank > 0) {
        let k =
          0.02 +
          0.075 *
            noise3(way.s * 1.9, 3 + Math.sign(way.w) * 2, 0.5) *
            smoothstep(0.25, 0.7, noise3(way.s * 0.8 + 9, 1.5 + Math.sign(way.w), 2));
        for (const [wx, wz, r] of WELLS) {
          const d = hypot(x - wx, z - wz);
          if (d < r + 0.2) k *= smoothstep(r * 0.75, r + 0.2, d);
        }
        y += bank * k * (1 - trodden(x, z));
      }
    }
    const tr = trodden(x, z);
    if (tr > 0) y += (0.05 * tr * (1 - tr) - 0.026 * tr) * (way ? smoothstep(KERB, KERB + 0.2, abs(way.w)) : 1); // a trough, and what the boots have pushed aside
    const r = sqrt(x * x + z * z);
    if (r > 8.55)
      y +=
        0.085 *
        smoothstep(8.62, 9.2, r) ** 2 *
        (0.35 + 1.1 * noise3(x * 0.9 + 4, 2, z * 0.9)) *
        (way ? smoothstep(0.35, 0.9, abs(way.w)) : 1); // snow climbs the glass
    return y * clear;
  };
}

/** 0..1 where the wind has scoured the open field. */
export const scoured = (x, z) => smoothstep(0.55, 0.78, fbm3(x * 0.62 + 40, 6, z * 0.62, 3));

/** 0..1 the grounds of the Stampede, where everybody stands about: round the wheel, the midway, the infield and the barns. */
const FAIR = [
  ['wheel', 1.3],
  ['midway', 1.25],
  ['fortune', 0.6],
  ['rodeo', 1.3],
  ['barns', 1.0],
];
export function fairground(x, z) {
  if (x > -3.6 || z > 4.2 || z < -4.8) return 0;
  const n = 0.5 * (noise3(x * 1.4 + 7, 3, z * 1.4) - 0.5) + 0.22 * (noise3(x * 4.1, 6, z * 4.1) - 0.5);
  let m = 0;
  for (const [name, r] of FAIR) m = max(m, 1 - smoothstep(0.55, 1.1, (hypot(x - ANCHORS[name].x, z - ANCHORS[name].z) + n * r) / r));
  return m;
}

/** How thin the snow lies, 0 deep .. 1 bare, before the fine noise in the shader breaks the edges. */
function thinness(x, z, lf, way, nDome) {
  let t = 0.1 + 0.39 * scoured(x, z);
  // clean banks set the paving off
  if (way) {
    const a = abs(way.w);
    t = max(
      t * smoothstep(KERB + 0.1, KERB + 0.75, a),
      0.44 * (1 - smoothstep(0.3, HALF + 0.05, a)),
      0.3 * (1 - smoothstep(KERB, KERB + 0.12, a)),
    );
  }
  // shingle shows here and there along the river, a hand above the ice: between the two there is always a strip of snow
  t = max(t, 0.64 * smoothstep(0.17, 0.27, lf) * (1 - smoothstep(0.3, 0.48, lf)) * smoothstep(0.42, 0.62, noise3(x * 1.3 + 3, 8, z * 1.3)));
  t = max(t, 0.5 * (1 - smoothstep(DOME.foot + 0.1, DOME.foot + 0.55, nDome)));
  // needles and roots under the trees
  for (const c of SPRUCES) {
    const d = hypot(x - c.x, z - c.z);
    if (d < 0.7) t = max(t, 0.72 * (1 - smoothstep(0.16, 0.62 * c.s, d)));
  }
  for (const c of POPLARS) {
    const d = hypot(x - c.x, z - c.z);
    if (d < 0.6) t = max(t, 0.6 * (1 - smoothstep(0.1, 0.5 * c.s, d)));
  }
  return t;
}

/** How far a place lies below the land round it (above 0) or over it. */
const hollow = (terrain, x, z) => {
  let mean = 0;
  for (let k = 0; k < 5; k++) {
    const a = k * 1.2566 + 0.3;
    mean += terrain.heightAt(x + sin(a) * 0.42, z + cos(a) * 0.42) / 5;
  }
  return mean - terrain.heightAt(x, z);
};

let kept = null;
/**
 * The field as one sees it, for a drift that runs out into it, in the frame of the thing it lies against: that stands at (X, Y, Z) and is turned by `turn`.
 * ground(x, z): the height of the snow. Laid on terrain.heightAt, the rim of a drift would float over a trodden trough or drown in a bank.
 * blue(x, z), 0..1: what the shader of the ground makes of hollows and of thin and trodden snow there, as one `dip` for snowDepth (core/material.js) and without the fine noise.
 */
export function snowField(terrain, X, Y, Z, turn = 0) {
  if (kept?.terrain !== terrain) {
    const path = new Walk(terrain);
    kept = { terrain, path, relief: makeRelief(path) };
  }
  const { path, relief } = kept,
    c = cos(turn),
    s = sin(turn),
    at = (f) => (x, z) => f(X + x * c + z * s, Z - x * s + z * c);
  return {
    ground: at((x, z) => terrain.heightAt(x, z) + relief(x, z) - Y),
    blue: at((x, z) => {
      const dip = min(0.9, max(0, hollow(terrain, x, z) * 9.9)),
        glassy = smoothstep(0.27, 0.57, thinness(x, z, riverField(x, z), path.locate(x, z, 1.7), dome(x, z)));
      return (1 - (1 - 0.255 * dip) * (1 - 0.1 * glassy) * (1 - 0.119 * trodden(x, z))) / 0.255; // the red each of them takes away, and the dip that takes as much
    }),
  };
}

export async function groundGeometry(terrain, path, breathe) {
  const r = rng('ground-points'),
    relief = makeRelief(path),
    xs = [],
    zs = [],
    put = (x, z) => {
      xs.push(x);
      zs.push(z);
    };
  const mount = (x, z) => terrain.peaksAt(x, z) - landHeight(x, z);
  // The mountains' own mesh takes over on their slope: there the field sinks out of its way, a little at first (nature/lib/sites.js counts on how much), then down to the land they stand on
  const height = (x, z) => {
    const m = mount(x, z),
      y = terrain.heightAt(x, z) + relief(x, z) - 0.12 * smoothstep(DOME.foot - 0.03, DOME.foot - 0.12, dome(x, z)); // under the building's floor
    if (m < 0.02) return y;
    return lerp(
      y - 0.16 * smoothstep(0.02, 0.5, m) * smoothstep(0.05, 0.6, GROUND_R - hypot(x, z)),
      GROUND + landHeight(x, z) - 0.15,
      smoothstep(0.2, 0.42, m),
    );
  };

  // 1 the rim, where the land meets the inside of the glass
  const RIM = 336,
    rim = [];
  for (let i = 0; i < RIM; i++) {
    const a = (i / RIM) * PI * 2,
      sx = sin(a),
      sz = cos(a);
    let q = GROUND_R;
    for (let k = 0; k < 5; k++) {
      const y = height(sx * q, sz * q);
      q = sqrt(max(1, R_IN * R_IN - y * y));
    }
    rim.push(q);
    put(sx * q, sz * q);
  }
  for (const inset of [0.07, 0.17])
    for (let i = 0; i < RIM; i++) {
      const a = ((i + (inset > 0.1 ? 0 : 0.5)) / RIM) * PI * 2,
        q = rim[i] - inset;
      put(sin(a) * q, cos(a) * q);
    }
  // 2 rows along the paving, so that the banks and the bed have clean lines
  const rows = [0, 0.24, 0.42, 0.475, 0.51, 0.545, 0.6, 0.66, 0.73, 0.81, 0.92],
    q = {};
  const inGlass = (x, z, pad) => hypot(x, z) < GROUND_R - pad;
  rows.forEach((w, k) => {
    for (const side of k ? [-1, 1] : [1]) {
      const step = k < 3 ? 0.11 : 0.085;
      for (let s = (k % 2) * step * 0.5; s < path.length + 0.25; s += step) {
        path.at(s, side * (w + (k > 5 ? (r() - 0.5) * 0.03 : 0)), q);
        const e = max(0, s - path.length);
        if (inGlass(q.x, q.z, 0.24)) put(q.x + q.tx * e, q.z + q.tz * e);
      }
    }
  });
  // 3 everywhere else a quadtree, one jittered point to a leaf
  const want = (x, z) => {
    const lf = riverField(x, z);
    if (lf < 0.42 && lf > -0.22) return 0.05;
    if (trodden(x, z) > 0.02) return 0.095;
    if (fairground(x, z) > 0.05) return 0.13;
    const plaza = max(0, dome(x, z) - PLAZA, 2 - z),
      shore = lf < 0.9 ? 0 : lf - 0.9;
    return 0.1 + 0.11 * clamp(min(plaza, shore) * 0.9);
  };
  const leaf = (x0, z0, c) => {
    const x = x0 + c / 2,
      z = z0 + c / 2;
    if (hypot(x, z) > GROUND_R + c) return;
    if (c > 0.06 && c * 0.86 > want(x, z)) {
      const h = c / 2;
      leaf(x0, z0, h);
      leaf(x0 + h, z0, h);
      leaf(x0 + h, z0 + h, h);
      leaf(x0, z0 + h, h);
      return;
    }
    const px = x + (r() - 0.5) * c * 0.55,
      pz = z + (r() - 0.5) * c * 0.55;
    if (hypot(px, pz) > GROUND_R - 0.26 || riverField(px, pz) < -0.42 || mount(px, pz) > 0.6 || dome(px, pz) < DOME.foot - 0.45) return;
    const way = path.locate(px, pz, 1.05);
    if (way && way.s > -0.05 && way.s < path.length + 0.2 && abs(way.w) < 0.97) return;
    put(px, pz);
  };
  for (let j = 0; j < 52; j++) {
    const jj = j;
    for (let i = 0; i < 52; i++) leaf(-9.62 + (jj % 2 ? 51 - i : i) * 0.37, -9.62 + jj * 0.37, 0.37);
    if (j % 6 === 5) await breathe();
  }
  const T = delaunay(xs, zs);
  await breathe();

  // 4 heights, normals, and what the shader wants to know about each place
  const n = xs.length,
    extra = RIM * 4,
    pos = new Float32Array((n + extra) * 3),
    nor = new Float32Array((n + extra) * 3),
    g0 = new Uint8Array((n + extra) * 4),
    g1 = new Uint8Array((n + extra) * 4),
    way = new Float32Array((n + extra) * 2).fill(9);
  const b = (x) => Math.round(clamp(x) * 255),
    E = 0.035;
  for (let i = 0; i < n; i++) {
    const x = xs[i],
      z = zs[i],
      h = height(x, z),
      lf = riverField(x, z);
    const w = path.locate(x, z, 1.7),
      hx = height(x + E, z) - height(x - E, z),
      hz = height(x, z + E) - height(x, z - E),
      l = hypot(hx, 2 * E, hz);
    pos.set([x, h, z], i * 3);
    nor.set([-hx / l, (2 * E) / l, -hz / l], i * 3);
    const tr = trodden(x, z),
      a = w ? abs(w.w) : 9;
    const sheltered = max(
      1 - smoothstep(0.5, 1.1, a),
      tr,
      1 - smoothstep(0.05, 0.4, lf),
      0.8 * (1 - smoothstep(PLAZA, PLAZA + 0.7, dome(x, z))),
    );
    g0.set(
      [
        b(0.5 + hollow(terrain, x, z) * 5.5),
        b((1 - sheltered) * (0.55 + 0.6 * noise3(x * 0.7, 12, z * 0.7))),
        b(thinness(x, z, lf, w, dome(x, z))),
        b(tr),
      ],
      i * 4,
    );
    const court = max(1 - smoothstep(0.75, 1.05, a), 1 - smoothstep(PLAZA, PLAZA + 0.4, dome(x, z)));
    g1.set([b(court), b(1 - smoothstep(0.05, 0.5, abs(lf - 0.15))), b(fairground(x, z)), 0], i * 4);
    if (w) way.set([a + 7 * max(0, w.s - path.length - 0.02), w.s], i * 2); // past the last stone it is no longer a path
    if (i % 700 === 699) await breathe();
  }
  // 5 triangles: none under the ice, none deep inside the mountains, none under the Dome, whose floor lies lower. And none outside the glass: where a river comes in,
  // its bed lies deeper and the rim bends inward, and a triangle from bank to bank would hang over that bay like a sail
  const idx = [],
    water = (i) => riverField(xs[i], zs[i]) < -0.34,
    under = (i) => dome(xs[i], zs[i]) < DOME.foot - 0.04,
    high = (i) => mount(xs[i], zs[i]) > 0.45,
    // the bank goes on under the ice, and at the clear window it would lie between the eye and whatever swims there
    pane = (i) => hypot((xs[i] - WINDOW.x) / (1.25 * WINDOW.rx + 0.02), (zs[i] - WINDOW.z) / (1.25 * WINDOW.rz + 0.02)) < 1,
    iced = (i) => pos[i * 3 + 1] < WATER - 0.01,
    outside = (A, B, C) => {
      const x = (xs[A] + xs[B] + xs[C]) / 3,
        z = (zs[A] + zs[B] + zs[C]) / 3,
        a = (((atan2(x, z) / (PI * 2)) % 1) + 1) * RIM,
        i = floor(a);
      return hypot(x, z) > lerp(rim[i % RIM], rim[(i + 1) % RIM], a - i) + 0.002;
    };
  for (let i = 0; i < T.length; i += 3) {
    const [A, B, C] = [T[i], T[i + 1], T[i + 2]];
    if (A < RIM && B < RIM && C < RIM && outside(A, B, C)) continue;
    if ((water(A) && water(B) && water(C)) || (high(A) && high(B) && high(C)) || (under(A) && under(B) && under(C))) continue;
    if ((pane(A) || pane(B) || pane(C)) && iced(A) && iced(B) && iced(C)) continue;
    idx.push(A, C, B);
  }
  // 6 the skirt: snow packed against the glass
  const lev = [0, 0.16, 0.5, 1];
  lev.forEach((f, k) => {
    for (let i = 0; i < RIM; i++) {
      const a = (i / RIM) * PI * 2,
        top = pos[i * 3 + 1],
        y = lerp(top, FLOOR, f),
        q2 = k ? sqrt(R_IN * R_IN - y * y) : rim[i],
        j = n + k * RIM + i;
      pos.set([sin(a) * q2, y, cos(a) * q2], j * 3);
      nor.set([sin(a), 0.12, cos(a)], j * 3);
      g0.set([128, 0, 0, 0], j * 4);
      g1.set([0, 0, b(0.02 + (top - y) / 1.25), 255], j * 4);
      if (k) {
        const u = n + (k - 1) * RIM + i,
          v = n + (k - 1) * RIM + ((i + 1) % RIM),
          c = j,
          d = n + k * RIM + ((i + 1) % RIM);
        idx.push(u, d, v, u, c, d);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(nor, 3));
  g.setAttribute('aG0', new BufferAttribute(g0, 4, true));
  g.setAttribute('aG1', new BufferAttribute(g1, 4, true));
  g.setAttribute('aWay', new BufferAttribute(way, 2));
  g.setIndex(new BufferAttribute(n + extra < 65536 ? new Uint16Array(idx) : new Uint32Array(idx), 1));
  g.computeBoundingSphere();
  g.name = 'ground';
  return g;
}
