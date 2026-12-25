import { Vector3 } from 'three';
import { ANCHORS, BOW, ELBOW, FOOTBRIDGE, LAMPS, POPLARS, SPRUCES } from '../../core/layout.js';
import { riverField } from '../../core/heightfield.js';
import { rng } from '../../core/random.js';
import { groveOf } from './lib/grove.js';
import { glassAt } from './lib/shape.js';
import { briar, fescue, osier } from './lib/shrubs.js';

// Low growth that ties the big things to the ground: red osier dogwood in thickets along both rivers, wild roses beside the paths, and tussocks of
// fescue where nobody walks.
const KINDS = { osier, rose: briar, grass: fescue },
  SPOTS = [
    // [what, near, bearing in degrees, distance, how many]
    ['rose', 'camp', 150, 1.25, 2],
    ['rose', 'bench', 60, 0.75, 2],
    ['rose', 'station', 200, 1.3, 2],
    ['rose', 'bears', 100, 0.9, 2],
    ['grass', 'camp', 250, 1.3, 4],
    ['grass', 'mailbox', 200, 0.6, 3],
    ['grass', 'bench', 300, 0.7, 4],
    ['grass', 'boat', 200, 0.75, 4],
    ['grass', 'barns', 250, 1.3, 3],
    ['grass', 'rodeo', 300, 1.5, 3],
    ['grass', 'wheel', 120, 1.55, 4],
    ['grass', 'plaza88', 80, 1.75, 4],
  ],
  // the thickets along the water: [river, how far along it 0..1, which bank, how many]
  BANKS = [
    [ELBOW, 0.2, 1, 5],
    [ELBOW, 0.33, -1, 4],
    [ELBOW, 0.55, 1, 5],
    [ELBOW, 0.74, 1, 4],
    [BOW, 0.09, -1, 4],
    [BOW, 0.2, 1, 5],
    [BOW, 0.36, -1, 4],
    [BOW, 0.42, 1, 5],
    [BOW, 0.6, -1, 4],
    [BOW, 0.83, -1, 5],
    [BOW, 0.9, 1, 4],
  ];
// What stands there already, and how much room it needs.
const KEEP = {
  hat: 0.75,
  marquee: 0.9,
  breakfast: 0.7,
  horse: 0.6,
  wheel: 1.4,
  midway: 1.0,
  fortune: 0.5,
  rodeo: 1.15,
  barns: 1.0,
  plaza88: 1.4,
  bears: 0.5,
  sled: 0.9,
  tower: 0.6,
  station: 0.9,
  peaceBridge: 1.5,
  camp: 0.95,
  mailbox: 0.3,
  bench: 0.4,
  boat: 0.6,
};
export const room = (x, z) => {
  // how far a point is from the nearest of them
  let d = 9;
  for (const id in KEEP) d = Math.min(d, Math.hypot(ANCHORS[id].x - x, ANCHORS[id].z - z) - KEEP[id]);
  for (const l of LAMPS) d = Math.min(d, Math.hypot(l.x - x, l.z - z) - 0.24);
  for (const [u, v] of [FOOTBRIDGE.from, FOOTBRIDGE.to]) d = Math.min(d, Math.hypot(u - x, v - z) - 0.34);
  return d;
};

/** One group of it, for the grove and for the workshop (core/works/bench.js). */
export const shrubs =
  ({ what, list }) =>
  (k) => {
    for (const b of list) KINDS[what](k, b);
  };

export default {
  id: 'undergrowth',
  order: 46,
  init(ctx) {
    const grove = groveOf(ctx),
      { terrain } = ctx,
      r = rng('undergrowth'),
      taken = [...POPLARS, ...SPRUCES].map((p) => [p.x, p.z, 0.24]);
    /** May something of that kind stand there? Then this is what it needs to know. */
    const plant = (what, x, z, R, h) => {
      if (room(x, z) < R) return null;
      const at = (u, v) => terrain.heightAt(x + u * R, z + v * R),
        y = at(0, 0),
        sx = (at(1, 0) - at(-1, 0)) / 2 / R,
        sz = (at(0, 1) - at(0, -1)) / 2 / R,
        bump = Math.max(Math.abs(at(1, 0) - y - sx * R), Math.abs(at(0, 1) - y - sz * R)) / R;
      if (
        Math.hypot(sx, sz) > (what === 'rose' ? 0.3 : 0.75) ||
        bump > (what === 'osier' ? 0.3 : 0.12) ||
        !terrain.clear(x, z, { path: 0.42 + R, shore: what === 'osier' ? 0.2 : 0.1 + R, edge: 0.3 }) ||
        Math.hypot(x, z) > glassAt(y, R + 0.12) ||
        taken.some(([u, v, q]) => Math.hypot(u - x, v - z) < (what === 'osier' ? q * 0.5 + R * 0.6 : q + R * 0.8))
      )
        return null;
      taken.push([x, z, R]);
      return { x, y, z, sx, sz, r: R, h, seed: r() * 90 };
    };
    const group = (what, id, list, near, mid) => {
      if (!list.length) return;
      const centre = list.reduce((v, b) => v.add(b), new Vector3()).divideScalar(list.length),
        radius = Math.max(...list.map((b) => Math.hypot(b.x - centre.x, b.z - centre.z) + b.r));
      grove.add({
        id: `${what}:${id}`,
        centre,
        radius,
        near,
        mid,
        build: shrubs({ what, list }),
        recipe: ['shrubs', { what, list }],
        cast: what !== 'grass',
      });
    };
    for (const [n, [river, along, bank, many]] of BANKS.entries()) {
      const f = along * (river.length - 1),
        i = Math.min(river.length - 2, Math.floor(f)),
        [ax, az, aw] = river[i],
        [bx, bz, bw] = river[i + 1],
        t = f - i,
        l = Math.hypot(bx - ax, bz - az),
        ux = (bx - ax) / l,
        uz = (bz - az) / l,
        list = [];
      for (let e = 0, tries = 0; e < many && tries < 90; tries++) {
        const s = r.range(-0.1, 0.1) * (4 + tries / 12) + (e - many / 2) * 0.17,
          R = r.range(0.13, 0.23);
        // from the middle of the river outward until the bank begins
        let o = (aw + (bw - aw) * t) * 0.6,
          x = 0,
          z = 0;
        do {
          o += 0.05;
          x = ax + (bx - ax) * t + ux * s - uz * o * bank;
          z = az + (bz - az) * t + uz * s + ux * o * bank;
        } while (riverField(x, z) < 0.24 && o < 2.2);
        o += r.range(0, 0.22);
        const b = plant(
          'osier',
          ax + (bx - ax) * t + ux * s - uz * o * bank,
          az + (bz - az) * t + uz * s + ux * o * bank,
          R,
          R * r.range(1.35, 1.9),
        );
        if (!b) continue;
        list.push(b);
        e++;
      }
      group('osier', n, list, 1.5, 5.2);
    }
    for (const [what, near, bearing, dist, n] of SPOTS) {
      const c = ANCHORS[near];
      if (!c) continue;
      const list = [];
      for (let i = 0, tries = 0; i < n && tries < 160; tries++) {
        // the longer it takes, the wider it looks
        const wide = tries / 160,
          a = (bearing * Math.PI) / 180 + r.range(-1, 1) * (0.14 + 0.5 * wide) + i * 0.16,
          d = dist + r.range(-0.1, 0.24 + 0.4 * wide) + i * 0.05,
          R = what === 'rose' ? r.range(0.13, 0.2) : r.range(0.12, 0.18),
          b = plant(what, c.x + Math.sin(a) * d, c.z + Math.cos(a) * d, R, what === 'rose' ? R * r.range(0.8, 1.1) : r.range(0.1, 0.15));
        if (!b) continue;
        list.push(b);
        i++;
      }
      group(what, `${near}:${bearing}`, list, 1.4, 4.6);
    }
    grove.commit();
  },
};
