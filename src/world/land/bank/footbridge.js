// A swinging bridge, as there are over the Elbow: two gateways of timber, two cables over them, and a walk of planks that hangs between. It runs along z, y = 0 is GROUND.
import { READ } from '../../../core/ink.js';
import { mixColor } from '../../../core/kit.js';
import { css } from '../../../core/palette.js';
import { clamp, lerp, noise3, smoothstep } from '../../../core/random.js';
import { drift, loaf, plate } from './heap.js';

const { PI, floor, max } = Math;
export const TOP = 0.61, // the saddles of the cables: from there it hangs
  WIDE = 0.142; //          half the width of the walk
const POST = 0.182,
  RAMP = 0.23,
  RAIL = 0.185;
const TIMBER = mixColor('cedarwood', 'walnut', 0.35),
  PLANK = mixColor('weathered', 'board', 0.42),
  IRON = { kind: 'metal', color: mixColor('iron', 'pine', 0.35), rough: 0.55, metal: 0.25, snow: 0.4 },
  WIRE = { kind: 'metal', color: 'steel', rough: 0.45, metal: 0.6, snow: 0.25 };

/** half: half the distance between the gateways. ground(x, z): the land, or the ice, in this frame */
export function plan(half, land, ice) {
  const ground = (x, z) => max(ice, land(x, z));
  const a = ground(0, -half - RAMP),
    b = ground(0, half + RAMP),
    ends = [max(0.05, ground(0, -half) + 0.03), max(0.05, ground(0, half) + 0.03)];
  /** The upper side of the walk, ramps included. */
  const deck = (z) => {
    if (z < -half) return lerp(ends[0], a + 0.006, clamp((-half - z) / RAMP));
    if (z > half) return lerp(ends[1], b + 0.006, clamp((z - half) / RAMP));
    const t = (z + half) / (2 * half);
    return lerp(ends[0], ends[1], t) + 0.036 * (1 - (2 * t - 1) ** 2);
  };
  const low = deck(0) + 0.175;
  /** The cable between the gateways. */
  const cable = (z) => low + (TOP - low) * (z / half) ** 2;
  return { half, ground, ice, deck, cable, reach: half + RAMP };
}

/** What stands: gateways, ramps, the stays and what they are tied to. */
export function banks(k, b, ctx) {
  const d = k.d,
    fine = d === 2,
    { half, ground, deck } = b,
    W = { kind: 'wood', color: TIMBER, snow: 0.45 };
  for (const s of [-1, 1]) {
    const z = s * half,
      foot = [-POST, POST].map((x) => ground(x, z) - 0.12);
    // the gateway: posts, a beam that reaches past them, one more below it, and braces in the corners
    [-POST, POST].forEach((x, i) => {
      const h = TOP - foot[i];
      k.box(0.03, h, 0.034, { ...W, at: [x, foot[i] + h / 2, z], bevel: fine ? 0.004 : 0, wob: 0.001 });
      if (d) k.box(0.036, 0.05, 0.04, { ...IRON, at: [x, ground(x, z) + 0.02, z], bevel: fine ? 0.003 : 0 });
      if (d) k.box(0.034, 0.012, 0.05, { ...IRON, at: [x, TOP + 0.022, z], bevel: fine ? 0.003 : 0 });
    });
    k.box(POST * 2 + 0.13, 0.034, 0.04, { ...W, at: [0, TOP + 0.002, z], bevel: fine ? 0.005 : 0, wob: 0.001 });
    if (d) {
      k.box(POST * 2, 0.022, 0.022, { ...W, at: [0, TOP - 0.105, z], bevel: fine ? 0.003 : 0 });
      for (const x of [-1, 1])
        k.box(0.016, 0.1, 0.016, { ...W, at: [x * (POST - 0.04), TOP - 0.052, z], rot: [0, 0, x * 0.72], bevel: fine ? 0.002 : 0 });
      if (fine)
        for (const x of [-1, 1])
          for (const y of [TOP + 0.002, TOP - 0.105])
            k.cyl(0.0042, 0.0042, 0.05, { ...IRON, seg: 7, at: [x * POST, y, z], rot: [PI / 2, 0, 0] });
    }
    // the ramp
    const y0 = deck(z),
      y1 = deck(s * b.reach),
      l = Math.hypot(RAMP, y1 - y0),
      lean = Math.atan2(y1 - y0, RAMP),
      n = d ? 6 : 1;
    k.at([0, (y0 + y1) / 2 - 0.004, z + (s * RAMP) / 2], [-s * lean, 0, 0], () => {
      for (let i = 0; i < n; i++)
        k.box(WIDE * 2 + 0.01 * (k.rng() - 0.5), 0.0095, l / n - (d ? 0.005 : 0), {
          kind: 'wood',
          grain: 'x',
          color: mixColor(PLANK, TIMBER, 0.4 * k.rng()),
          at: [0.003 * (k.rng() - 0.5), 0, ((i + 0.5) / n - 0.5) * l],
          bevel: fine ? 0.002 : 0,
          wob: 0.0008,
          snow: 0.35,
        });
      if (d)
        for (const x of [-WIDE + 0.008, WIDE - 0.008])
          k.box(0.014, 0.062, l, { ...W, at: [x, -0.036, 0], snow: 0.2, bevel: fine ? 0.002 : 0 });
    });
    // the stays, and the blocks that hold them
    for (const x of [-POST, POST]) {
      const zz = z + s * (s > 0 ? 0.24 : 0.36),
        y = ground(x * 1.12, zz);
      k.tube(
        [
          [x, TOP + 0.03, z],
          [x * 1.06, (TOP + 0.03 + y + 0.03) / 2, (z + zz) / 2],
          [x * 1.12, y + 0.03, zz],
        ],
        0.0048,
        { ...WIRE, seg: 6, steps: 2 },
      );
      k.box(0.062, 0.07, 0.062, { kind: 'concrete', color: 'concrete', at: [x * 1.12, y + 0.002, zz], bevel: d ? 0.006 : 0, snow: 0.8 });
      if (fine) k.ball(0.0085, { ...IRON, sub: 2, at: [x * 1.12, y + 0.036, zz] });
    }
    // where a post stands in the river the ice has climbed it
    for (const x of [-POST, POST])
      if (ground(x, z) < b.ice + 0.004)
        for (let i = 0; i < [2, 5, 7][d]; i++) {
          const a = i * 1.05 + s;
          plate(k, [x + Math.sin(a) * 0.052, b.ice - 0.006, z + Math.cos(a) * 0.052], 0.03 + 0.016 * k.rng(), 0.45 + 0.5 * k.rng(), a + PI);
        }
    // snow on the beam, and swept off the ramp to both sides
    loaf(
      k,
      (t) => {
        const x = lerp(-POST - 0.06, POST + 0.06, t),
          e = max(0, 1 - (2 * t - 1) ** 8) ** 0.5;
        return { p: [x, TOP + 0.018, z], side: [0, 0, -1], w: 0.043, h: 0.026 * e * (0.75 + 0.5 * noise3(x * 12, s, 3)) + 0.001 };
      },
      [2, 8, 20][d],
      [2, 4, 7][d],
    );
    for (const x of [-0.18, 0.18])
      drift(k, [x, ground(x, z + s * 0.05), z + s * 0.03], [x * 1.05, ground(x, z + s * 0.24), z + s * 0.25], 0.1, 0.045);
  }
  if (!d) return;
  // a word to whoever comes from the camp
  const sign = ctx.ink.region('footbridge', 448, 80, (c, { w, h }) => {
    c.fillStyle = css('canvas');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${h * 0.66}px ${READ}`;
    c.fillText('PLEASE BOUNCE GENTLY', w / 2, h * 0.54, w * 0.93);
  });
  for (const s of [1, -1])
    k.at([0, TOP - 0.052, s * (half + 0.0225)], [0, s > 0 ? 0 : PI, 0], () => {
      k.box(0.236, 0.0435, 0.009, { kind: 'lacquer', color: 'pine', ink: sign, bevel: fine ? 0.002 : 0, snow: 0.4 });
      if (fine)
        for (const x of [-0.108, 0.108]) k.ball(0.0028, { kind: 'metal', color: 'silver', sub: 1, at: [x, 0, 0.0048], scale: [1, 1, 0.5] });
    });
}

/** What hangs: cables, hangers, rails and the walk, and a string of bulbs somebody has wound along the cables. */
export function hanging(k, b) {
  const d = k.d,
    fine = d === 2,
    { half, deck, cable } = b,
    N = [6, 12, 24][d];
  const along = (f, x, r, o, n = N) =>
    k.tube(
      Array.from({ length: n + 1 }, (_, i) => {
        const z = lerp(-half, half, i / n);
        return [x, f(z), z];
      }),
      r,
      { ...WIRE, seg: 6, steps: n, ...o },
    );
  for (const s of [-1, 1]) {
    const x = s * POST;
    along(cable, x, 0.0052);
    along((z) => deck(z) + RAIL, s * (WIDE + 0.016), d ? 0.0034 : 0.005);
    if (d) along((z) => deck(z) + RAIL * 0.52, s * (WIDE + 0.014), 0.0022);
    if (d) along((z) => deck(z) - 0.017, s * 0.112, 0.009, { kind: 'wood', color: TIMBER, seg: 4, snow: 0 });
    // hangers down to the ends of the bearers, and posts for the rail
    const n = d ? 11 : 3;
    for (let i = 1; i < n + 1; i++) {
      const z = lerp(-half, half, i / (n + 1)),
        y = deck(z);
      k.tube(
        [
          [x, cable(z), z],
          [x * 0.985, (cable(z) + y) / 2, z],
          [x * 0.965, y - 0.014, z],
        ],
        fine ? 0.0016 : 0.0024,
        { ...WIRE, seg: 5, steps: 2 },
      );
      if (d && s > 0)
        k.box(POST * 2 - 0.004, 0.011, 0.014, { kind: 'wood', color: TIMBER, at: [0, y - 0.0195, z], bevel: fine ? 0.002 : 0, snow: 0.2 });
      if (fine) {
        k.cyl(0.0042, 0.0042, 0.009, { ...IRON, seg: 8, at: [x, cable(z), z], rot: [PI / 2, 0, 0], bevel: 0.001 });
        k.box(0.007, RAIL, 0.007, {
          kind: 'wood',
          color: TIMBER,
          at: [s * (WIDE + 0.016), y + RAIL / 2 - 0.01, z],
          bevel: 0.001,
          snow: 0.2,
        });
      }
    }
    // bulbs
    const m = d ? 14 : 7;
    for (let i = 0; i < m; i++) {
      const z = lerp(-half, half, (i + 0.5) / m),
        y = cable(z) - 0.0135;
      k.ball(d ? 0.0078 : 0.0115, { kind: 'neon', color: 'lantern', snow: 0, sub: d ? 2 : 1, at: [x, y, z], scale: [1, 1.15, 1] });
      if (fine) k.cyl(0.0038, 0.0032, 0.0075, { ...IRON, color: 'ink', seg: 7, at: [x, y + 0.0095, z] });
    }
    // snow along the edge of the walk
    loaf(
      k,
      (t) => {
        const z = lerp(-half * 0.985, half * 0.985, t);
        return {
          p: [s * (WIDE - 0.021), deck(z) - 0.001, z],
          side: [1, 0, 0],
          w: 0.042 + 0.026 * noise3(z * 9, s, 1),
          h: (0.011 + 0.014 * noise3(z * 7, s, 6)) * smoothstep(0, 0.03, t) * smoothstep(1, 0.97, t) + 0.001,
        };
      },
      [4, 16, 44][d],
      [2, 3, 7][d],
    );
  }
  // the planks. Nobody has ever replaced more than one at a time
  if (!d) {
    k.sheet((u, v) => { const z = lerp(half, -half, v); return [lerp(-WIDE, WIDE, u), deck(z), z]; }, 1, N, { kind: 'wood', color: PLANK, grain: 'u', exact: true, thick: 0.012, snow: 0.35 }); // prettier-ignore
    return;
  }
  const n = Math.round((half * 2) / 0.0435),
    step = (half * 2) / n;
  for (let i = 0; i < n; i++) {
    const z = -half + (i + 0.5) * step,
      g = k.rng(),
      slope = (deck(clamp(z + 0.01, -half, half)) - deck(clamp(z - 0.01, -half, half))) / 0.02;
    k.box(WIDE * 2 + 0.012 * (k.rng() - 0.5), 0.0105, step - 0.0062, {
      kind: 'wood',
      grain: 'x',
      color: floor(g * 9) === 4 ? 'board' : mixColor(PLANK, TIMBER, 0.5 * g),
      at: [0.005 * (k.rng() - 0.5), deck(z) - 0.0052, z],
      rot: [-slope, 0.02 * (k.rng() - 0.5), 0.012 * (k.rng() - 0.5)],
      bevel: fine ? 0.0022 : 0,
      snow: 0.3,
    });
    if (fine)
      for (const x of [-0.112, 0.112])
        k.ball(0.0021, { kind: 'metal', color: 'steel', sub: 1, at: [x, deck(z) + 0.0002, z], scale: [1, 0.5, 1], snow: 0 });
  }
}
