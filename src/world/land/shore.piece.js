// Everything at the water's edge that nobody has put there: boulders frozen in where they stood, stones the river has rounded, dry grass and cattails, a poplar
// that came down with the high water, and a stump with the marks of somebody who works at night.
import { WATER } from '../../core/layout.js';
import { riverField } from '../../core/heightfield.js';
import { TAU, rng } from '../../core/random.js';
import { stump, trunk } from './bank/driftwood.js';
import { prairie, reeds } from './ground/grasses.js';
import { trodden } from './ground/path.js';
import { rock } from './ground/rocks.js';

const { cos, hypot, max, min, sin } = Math;
const BIG = [0, 2, 4],
  MID = [0, 1, 3],
  SMALL = [-1, 0, 1];
const STUMP = [4.56, 7.43], // next to the poplar
  POLE = [4.11, 7.6],
  LOG = [
    [5.34, 6.99], // where the trail comes down to the water: people sit here
    [6.03, 6.66],
  ];

/** From about here to the waterline, and `off` up the bank from it (or out on the ice: < 0). */
function snap(x, z, off = 0) {
  const e = 0.03;
  for (let i = 0; i < 14; i++) {
    const f = riverField(x, z) - 0.15 - off,
      gx = (riverField(x + e, z) - riverField(x - e, z)) / (2 * e),
      gz = (riverField(x, z + e) - riverField(x, z - e)) / (2 * e),
      g = max(0.2, gx * gx + gz * gz);
    x -= (0.7 * f * gx) / g;
    z -= (0.7 * f * gz) / g;
  }
  return [x, z];
}

export default {
  id: 'shore',
  anchor: { x: 0, z: 0, h: 0 },
  y: WATER,
  lod: [1.9, 9],
  static(k, ctx) {
    const { terrain } = ctx,
      ground = (x, z) => max(0, terrain.heightAt(x, z) - WATER),
      // the lowest ground near by: the bank is steep, and what lies deep in it may still show at its foot
      bed = (x, z) => min(ground(x, z), ground(x + 0.04, z), ground(x - 0.04, z), ground(x, z + 0.04), ground(x, z - 0.04)) - 0.01;
    // Whatever stands here stands here at every distance, only with fewer facets: nothing may spring up while one comes nearer
    const B = (x, z, off, r, seed, o = {}) => {
      const [a, b] = snap(x, z, off);
      rock(k, [a, ground(a, b), b], r, { seed, turn: seed * 1.7, cuts: BIG, tone: 0.75, worn: 0.45, bed, ...o });
    };

    // ---- where the rivers meet, on the side of the camp
    B(-3.3, 6.62, 0.03, [0.2, 0.15, 0.165], 3);
    B(-3.04, 6.84, 0.06, [0.13, 0.1, 0.115], 8, { cuts: [0, 1, 4] });
    B(-3.55, 6.38, -0.01, [0.1, 0.07, 0.09], 11, { cuts: MID });
    B(-2.98, 6.62, -0.13, [0.08, 0.05, 0.07], 5, { cuts: MID, worn: 0.8 });
    // ---- the mouth of the Elbow, on the side of the plaza
    B(-3.72, 5.7, 0.02, [0.165, 0.12, 0.14], 21);
    B(-2.75, 5.85, -0.03, [0.095, 0.07, 0.085], 14, { cuts: MID });
    B(-2.2, 5.9, 0.03, [0.11, 0.065, 0.09], 33, { cuts: MID, worn: 0.8 });
    // ---- broken limestone, tipped at the ends of the footbridge so that the high water leaves them alone
    for (const [x, z, s, seed] of [
      [-5.92, 4.98, 0.105, 27],
      [-6.12, 4.86, 0.075, 28],
      [-5.12, 5.04, 0.1, 45],
      [-4.95, 5.14, 0.07, 46],
      [-5.5, 5.92, 0.095, 52],
      [-5.72, 5.84, 0.07, 53],
      [-4.8, 5.98, 0.1, 54],
    ])
      B(x, z, 0.02, [s * 1.15, s * 0.78, s], seed, { cuts: MID, worn: 0, tone: 0.95 });
    // ---- up the Elbow
    B(-7.3, 4.36, 0.05, [0.15, 0.115, 0.13], 57, { cuts: [0, 1, 4] });
    B(-7.56, 4.18, 0, [0.08, 0.055, 0.07], 60, { cuts: MID, worn: 0.8 });
    B(-6.35, 5.6, 0.04, [0.13, 0.09, 0.11], 63, { cuts: MID });
    // ---- on the right, by the boat
    B(6.74, 5.02, 0.03, [0.15, 0.11, 0.13], 66);
    B(6.98, 5.14, -0.05, [0.085, 0.055, 0.075], 71, { cuts: MID, worn: 0.8 });
    B(5.05, 5.45, 0.03, [0.1, 0.065, 0.085], 74, { cuts: MID, worn: 0.8 });
    // ---- the front bank, low, for nothing may stand between the desk and the water
    B(5.82, 6.4, -0.05, [0.13, 0.085, 0.11], 78, { cuts: MID });
    B(3.86, 7.1, -0.12, [0.085, 0.045, 0.07], 84, { cuts: MID, worn: 0.8 });
    B(2.2, 7.45, 0.02, [0.06, 0.032, 0.05], 85, { cuts: MID, worn: 1 });
    // ---- two flat ones before the plaza, to stand on and look
    B(0.85, 5.72, 0.04, [0.115, 0.05, 0.095], 87, { flat: 1, cuts: MID, sunk: 0.3, snow: 0.5 });
    B(2.75, 5.6, 0.05, [0.13, 0.052, 0.1], 90, { flat: 1, cuts: MID, sunk: 0.3, snow: 0.5 });

    // ---- river stones, everywhere, and more of them on the bars
    {
      const r = rng('river stones'),
        bars = [
          [-3.15, 6.75, 0.5],
          [-3.6, 5.75, 0.45],
          [5.1, 5.42, 0.5],
          [6.9, 5.2, 0.5],
          [6.1, 6.55, 0.45],
          [-7.3, 4.4, 0.5],
          [1.7, 5.68, 0.6],
        ];
      for (let i = 0; i < 84; i++) {
        const bar = i % 13 < 10 ? bars[(r() * bars.length) | 0] : null,
          a = r() * TAU,
          q = bar ? bar[2] * r() : 0,
          x0 = bar ? bar[0] + sin(a) * q : r.range(-8.4, 8.2),
          z0 = bar ? bar[1] + cos(a) * q : x0 < -2 ? 5.2 : r() < 0.5 ? 5.5 : 7.2,
          off = r.range(-0.1, 0.13),
          s = 0.011 + 0.036 * r() ** 2.2,
          round_ = [s * r.range(1, 1.4), s * r.range(0.55, 0.8), s],
          tone = r(),
          [x, z] = snap(x0, z0, off);
        if (hypot(x, z) > 9 || trodden(x, z) > 0.25 || hypot(x - 6, z - 5.72) < 0.42) continue;
        rock(k, [x, ground(x, z), z], round_, {
          seed: 100 + i,
          turn: i * 1.9,
          cuts: s > 0.034 ? [-1, s > 0.041 ? 1 : 0, 2] : s > 0.02 ? SMALL : [-1, -1, 0],
          tone,
          worn: 0.9,
          snow: s > 0.024 ? 1 : 0.5,
          bed,
        });
      }
    }

    // ---- grass, thickest where nobody walks
    const P = (x, z, off, o) => {
        const [a, b] = snap(x, z, off);
        prairie(k, `${x},${z}`, a, ground(a, b), b, { lee: 0.96, ...o });
      },
      R = (x, z, off, o) => {
        const [a, b] = snap(x, z, off);
        reeds(k, `${x},${z}`, a, 0, b, o);
      };
    P(-3.6, 6.45, 0.2, { n: 9, height: 0.33 });
    P(-3.2, 6.98, 0.17, { n: 6, height: 0.27 });
    P(-4.0, 5.62, 0.17, { n: 9, height: 0.32 });
    P(-4.42, 5.42, 0.24, { n: 6, height: 0.27 });
    P(-6.42, 4.72, 0.18, { n: 8, height: 0.32 });
    P(-7.75, 4.0, 0.2, { n: 9, height: 0.36 });
    P(5.3, 5.3, 0.17, { n: 7, height: 0.29 });
    P(6.55, 5.1, 0.16, { n: 9, height: 0.33 });
    P(5.62, 6.92, 0.17, { n: 8, height: 0.3 });
    P(2.36, 5.6, 0.1, { n: 4, height: 0.17, plumes: 0.3 });
    P(-0.9, 5.82, 0.05, { n: 4, height: 0.18, plumes: 0.3 });
    R(-6.3, 5.4, -0.12, { n: 11, height: 0.33, spread: 0.12 });
    R(-7.6, 4.3, -0.14, { n: 9, height: 0.32, spread: 0.1 });
    R(-4.55, 5.5, -0.1, { n: 8, height: 0.29, spread: 0.09 });
    R(7.4, 5.25, -0.14, { n: 10, height: 0.33, spread: 0.12 });

    trunk(k, ground, ...LOG);
    stump(k, ground, STUMP, POLE);
  },
  setup(ctx, h) {
    const [x, z] = STUMP,
      y = ctx.terrain.heightAt(x, z);
    h.touch({
      id: 'stump',
      name: 'A chewed stump',
      meaning: 'Somebody with two big teeth works nights on this bank. The poplar next door is a little nervous.',
      at: [x, y - WATER + 0.07, z],
      r: 0.12,
      order: 47,
      focus: { dist: 0.64, az: -0.6, el: 0.33 },
      act() {
        // he is not far: a tail comes down flat on the open water
        ctx.audio.play('splash', { at: [2.9, WATER, 6.5], gain: 0.55, rate: 0.8, caption: 'a tail slaps the water' });
        ctx.river.ripple?.(2.9, 6.5, 1);
        ctx.vapour.puff({ at: [2.9, WATER + 0.03, 6.5], count: 6, size: 0.06, spread: 0.18, color: 'snow', seconds: 0.9 });
      },
    });
  },
};
