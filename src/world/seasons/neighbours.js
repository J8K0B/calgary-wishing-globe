// June, and the week of Neighbour Day: one long table in the snow, and everybody has brought something.
import { css } from '../../core/palette.js';
import { mixColor } from '../../core/kit.js';
import { TAU } from '../../core/random.js';
import { mug, plate } from '../stampede/breakfast.js';
import { bystanders } from '../stampede/lib/bystanders.js';
import { lights, sign, written } from '../stampede/lib/lights.js';
import { bar, block, post } from '../stampede/lib/parts.js';
import { WORLD } from './lib.js';

export const words = () => ({
  name: 'Neighbour Day',
  meaning: 'One long table by the Dome, and everybody brings something. There is always too much pie.',
  seen: 'Beside the Dome stands a long table with a red checkered cloth, and people sit at it and eat pie under a string of lights.',
});

const { sin, cos } = Math,
  AT = { x: 4.0, z: 3.0, h: 0.72 },
  LONG = 1.5,
  TOP = 0.19,
  HANG = 0.075, // of the cloth, on both sides; and the top is three times as wide
  BENCH = { z: 0.235, y: 0.108 };

function check(c, { w, h }) {
  const n = 42,
    q = w / n;
  c.fillStyle = css('canvas');
  c.fillRect(0, 0, w, h);
  c.fillStyle = css('signal');
  c.globalAlpha = 0.52;
  for (let i = 0; i < n; i += 2) c.fillRect(i * q, 0, q, h);
  for (let j = 0; j * q < h; j += 2) c.fillRect(0, j * q, w, q);
  c.globalAlpha = 1;
}
/** Two ways of pie, and one of them has been started. */
function pie(k, x, z, filling, gone = 0) {
  const { d } = k,
    crust = mixColor('straw', 'cedarwood', 0.35),
    arc = TAU * (1 - gone);
  k.at([x, TOP + 0.003, z], [0, x * 5, 0], () => {
    k.lathe([[0.026, 0], [0.036, 0.011], [0.0385, 0.0115]], { seg: d ? 18 : 12, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
    k.lathe([[0.037, 0.011], [0.0365, 0.016], [0.031, 0.0155]], { seg: d ? 24 : 12, arc, kind: 'leather', color: crust, snow: 0 }); // prettier-ignore
    k.lathe([[0.033, 0.0125], [0.02, 0.0165], [0.0005, 0.0175]], { seg: d ? 18 : 12, arc, kind: 'lacquer', color: filling, rough: 0.25, snow: 0 }); // prettier-ignore
    if (d < 2 || gone) return;
    for (let i = -2; i < 3; i++)
      for (const r of [0, 1])
        k.box(0.0058, 0.0022, 2 * Math.sqrt(0.032 ** 2 - (i * 0.0125) ** 2), {
          at: r ? [i * 0.0125, 0.0183, 0] : [0, 0.0172, i * 0.0125],
          rot: [0, r ? 0 : TAU / 4, 0],
          kind: 'leather',
          color: crust,
          snow: 0,
          bevel: 0.0008,
        });
  });
}

function table(k, ctx, ground) {
  const { d } = k,
    wood = { kind: 'wood', color: 'board', snow: 0 };
  block(k, LONG, 0.013, 0.222, { at: [0, TOP - 0.008, 0], ...wood });
  for (const x of [-0.62, 0, 0.62]) for (const s of [-1, 1]) bar(k, [x, -0.03, s * 0.09], [x, TOP - 0.012, -s * 0.07], 0.0085, wood);
  const cells = ctx.ink.region('season:check', 420, 96, check),
    L = LONG + 0.03;
  k.sheet(
    (u, v) => {
      const s = v * 5,
        x = (u - 0.5) * L,
        side = s < 1 ? 1 : s > 4 ? -1 : 0, // the front hem, the top, the hem behind
        fall = side > 0 ? 1 - s : side < 0 ? s - 4 : 0,
        fold = 0.007 * sin(u * 46 + side) * fall;
      return [x, TOP + 0.001 - fall * HANG, side ? side * (1.5 * HANG + 0.004 * fall + fold) : (2.5 - s) * HANG];
    },
    [6, 36, 90][d],
    5,
    { exact: true, kind: 'cloth', color: 'canvas', ink: cells, snow: 0, wind: (x, y) => (y < TOP - 0.01 ? 0.12 * ((TOP - y) / HANG) : 0) },
  );
  for (const s of [-1, 1]) {
    block(k, LONG - 0.06, 0.013, 0.072, { at: [0, BENCH.y - 0.0065, s * BENCH.z], ...wood, snow: 0.2 });
    for (const x of [-0.6, 0, 0.6]) block(k, 0.014, BENCH.y + 0.02, 0.06, { at: [x, (BENCH.y - 0.04) / 2, s * BENCH.z], ...wood });
  }

  // what is on it
  if (d) {
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1]) {
        const x = -0.58 + i * 0.29 + s * 0.03;
        k.at([x, TOP + 0.002, s * 0.078], [0, i, 0], () => plate(k));
        k.at([x + 0.052, TOP + 0.002, s * 0.062], [0, i * 2 + s, 0], () =>
          mug(k, ['felt', 'signal', 'turquoise', 'amber'][(i + (s > 0 ? 2 : 0)) % 4]),
        );
      }
    // lemonade
    for (const x of [-0.29, 0.44]) {
      k.cyl(0.0205, 0.0235, 0.052, {
        at: [x, TOP + 0.002, 0.004],
        base: true,
        seg: 16,
        kind: 'lacquer',
        color: mixColor('amber', 'canvas', 0.5),
        rough: 0.08,
        snow: 0,
      });
      k.cyl(0.0235, 0.025, 0.012, { at: [x, TOP + 0.054, 0.004], base: true, seg: 16, open: true, kind: 'ice', color: 'ice', snow: 0 });
      if (d === 2) k.tube([[x + 0.022, TOP + 0.052, 0.004], [x + 0.042, TOP + 0.045, 0.004], [x + 0.04, TOP + 0.018, 0.004], [x + 0.021, TOP + 0.013, 0.004]], 0.0027, { seg: 7, steps: 12, kind: 'ice', color: 'ice', snow: 0 }); // prettier-ignore
    }
  }
  pie(k, -0.62, 0.0, 'wine');
  pie(k, -0.44, -0.012, 'ember', 0.3);
  pie(k, -0.02, 0.01, 'crimson');
  pie(k, 0.13, -0.012, 'riverBlue', 0.18);
  pie(k, 0.6, 0.006, 'amber');
  // half a watermelon, because it is June
  k.ball(0.046, {
    at: [0.3, TOP + 0.024, 0],
    rot: [-0.5, 0.4, 0],
    scale: [1.35, 0.52, 1],
    sub: d ? 2 : 1,
    kind: 'lacquer',
    color: 'pine',
    rough: 0.3,
    snow: 0,
  });
  k.at([0.3, TOP + 0.024, 0], [-0.5, 0.4, 0], () => {
    k.cyl(0.0425, 0.0425, 0.004, { at: [0, 0.0225, 0], scale: [1.35, 1, 1], seg: d ? 28 : 18, kind: 'leaf', color: 'signal', snow: 0 });
    if (d)
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4,
          q = 0.031 * Math.sqrt((i + 1) / 22);
        k.box(0.0028, 0.0012, 0.0045, {
          at: [1.35 * sin(a) * q, 0.0251, cos(a) * q],
          rot: [0, a, 0],
          kind: 'lacquer',
          color: 'ink',
          snow: 0,
          bevel: 0,
        });
      }
  });

  // who is here
  const list = [];
  for (let i = 0; i < 5; i++) {
    const x = -0.58 + i * 0.29,
      o = { h: BENCH.y };
    list.push({
      at: [x, 0, -BENCH.z],
      h: 0.1 * sin(i * 4),
      move: ['eat', 'sitwave', 'eat', 'sit', 'sitcheer'][i],
      t: i * 1.7,
      seed: 71 + i * 5,
      scale: i === 2 ? 0.86 : 1,
      o,
    });
    if (i !== 1)
      list.push({
        at: [x + 0.03, 0, BENCH.z],
        h: Math.PI + 0.12 * sin(i * 3),
        move: i % 2 ? 'eat' : 'sit',
        t: i,
        seed: 102 + i * 7,
        scale: i === 4 ? 0.8 : 1,
        o,
      });
  }
  list.push(
    { at: [-1.02, 0, 0.12], h: 1.7, move: 'lift', t: 0.4, seed: 140 },
    { at: [1.0, 0, 0.16], h: -1.9, move: 'wave', t: 0.3, seed: 151 },
  );
  bystanders(k, list.map((q) => ({ as: 'plain', ...q })), ground); // prettier-ignore

  // two poles, a string of lights, and a board for those who are too shy to sit down
  const poles = [-0.88, 0.88];
  for (const x of poles) post(k, x, 0, -0.05, 0.76, 0.0095, { round: true, color: 'weathered', kind: 'wood' });
  lights(k, [poles[0], 0.74, 0], [poles[1], 0.74, 0], {
    n: 17,
    sag: 0.1,
    r: 0.0125,
    colors: ['lantern', 'signal', 'lantern', 'turquoise', 'lantern', 'amber'],
  });
  sign(k, {
    at: [0, 0.052, 0.36],
    rot: [-0.12, 0, 0],
    w: 0.42,
    h: 0.098,
    color: 'canvas',
    frame: 'signal',
    ink: ctx.ink.region('season:sit', 320, 72, written('SIT DOWN, HAVE PIE', { color: 'crimson' })),
  });
}

export const piece = () => ({
  ...WORLD,
  two: false,
  anchor: AT,
  y: undefined,
  lod: [1.9, 9],
  static(k, ctx, h) {
    const c = cos(AT.h),
      s = sin(AT.h);
    table(k, ctx, (x, z) => ctx.terrain.heightAt(AT.x + x * c + z * s, AT.z - x * s + z * c) - h.at.y);
  },
  setup(ctx, h) {
    const lamp = h.lamp({ at: [0, 0.6, 0], color: 'lantern', power: 1.1, radius: 1.5 }),
      solid = h.solid({ type: 'box', at: [0, 0, 0], size: [LONG, 0.4, 0.55] }),
      touch = h.touch({
        id: 'long-table',
        name: 'The long table',
        meaning: 'Everybody brought something. Mostly pie',
        at: [0, 0.22, 0],
        r: 0.5,
        order: 34.5,
        focus: { dist: 1.9, az: -0.05, el: 0.2 },
      });
    return {
      dispose() {
        lamp.remove();
        solid();
        ctx.touch.remove(touch);
      },
    };
  },
});
