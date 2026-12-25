import { Vector3 } from 'three';
import { ANCHORS, LAMPS, POPLARS, SPRUCES } from '../../core/layout.js';
import { rng } from '../../core/random.js';
import { groveOf } from './lib/grove.js';
import { glassAt } from './lib/shape.js';
import { dome, sasa } from './lib/small.js';

// Low planting that ties the big things to the ground: domes of red osier and wild rose beside the paths, and tufts of prairie grass
// with their pale winter blades, bowed under the snow along the river and at the foot of the trees.
const SPOTS = [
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
  return d;
};

/** One group of it, for the grove and for the workshop (core/works/bench.js). */
export const shrubs =
  ({ what, list }) =>
  (k) => {
    for (const b of list) (what === 'rose' ? dome : sasa)(k, b);
  };

export default {
  id: 'undergrowth',
  order: 46,
  init(ctx) {
    const grove = groveOf(ctx),
      { terrain } = ctx,
      r = rng('undergrowth'),
      taken = [...POPLARS, ...SPRUCES].map((p) => [p.x, p.z, 0.24]);
    for (const [what, near, bearing, dist, n] of SPOTS) {
      const c = ANCHORS[near];
      if (!c) continue;
      const list = [];
      for (let i = 0, tries = 0; i < n && tries < 160; tries++) {
        // the longer it takes, the wider it looks
        const wide = tries / 160,
          a = (bearing * Math.PI) / 180 + r.range(-1, 1) * (0.14 + 0.5 * wide) + i * 0.16,
          d = dist + r.range(-0.1, 0.24 + 0.4 * wide) + i * 0.05,
          x = c.x + Math.sin(a) * d,
          z = c.z + Math.cos(a) * d,
          R = what === 'rose' ? r.range(0.13, 0.22) : r.range(0.15, 0.21);
        if (room(x, z) < R) continue;
        const h = (u, v) => terrain.heightAt(x + u * R, z + v * R),
          y = h(0, 0),
          sx = (h(1, 0) - h(-1, 0)) / 2 / R,
          sz = (h(0, 1) - h(0, -1)) / 2 / R,
          bump = Math.max(Math.abs(h(1, 0) - y - sx * R), Math.abs(h(0, 1) - y - sz * R)) / R;
        if (
          Math.hypot(sx, sz) > (what === 'rose' ? 0.3 : 0.75) ||
          bump > 0.12 ||
          !terrain.clear(x, z, { path: 0.42 + R, shore: 0.1 + R, edge: 0.3 }) ||
          Math.hypot(x, z) > glassAt(y, R + 0.12) ||
          taken.some(([u, v, q]) => Math.hypot(u - x, v - z) < q + R * 0.8)
        )
          continue;
        taken.push([x, z, R]);
        list.push({
          x,
          y,
          z,
          sx,
          sz,
          r: R,
          h: what === 'rose' ? R * r.range(0.72, 0.95) : r.range(0.1, 0.16),
          k: r.range(0.8, 1.1),
          seed: r() * 90,
        });
        i++;
      }
      if (!list.length) continue;
      const centre = list.reduce((v, b) => v.add(b), new Vector3()).divideScalar(list.length),
        radius = Math.max(...list.map((b) => Math.hypot(b.x - centre.x, b.z - centre.z) + b.r));
      grove.add({
        id: `${what}:${near}:${bearing}`,
        centre,
        radius,
        near: 1.4,
        mid: 4.6,
        build: shrubs({ what, list }),
        recipe: ['shrubs', { what, list }],
        solid:
          what === 'rose'
            ? (k) => {
                k.cast = true;
                for (const b of list) dome(k, b);
              }
            : null,
      });
    }
    this.spots = taken.slice(POPLARS.length + SPRUCES.length);
    grove.commit();
  },
};
