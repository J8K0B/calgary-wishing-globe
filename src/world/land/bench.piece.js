// The bench on the front bank. It looks over the water to the Dome, half of it has been brushed free of snow, and somebody has left a pair of mitts. Somebody else has
// put one of them on the post, as one does here, so that it can be found. Tap the bench and they clap, and from over the water the Dome claps back.
import { Euler, Quaternion, Vector3 } from 'three';
import { Clay } from '../../core/clay.js';
import { READ } from '../../core/ink.js';
import { mixColor } from '../../core/kit.js';
import { ANCHORS } from '../../core/layout.js';
import { css } from '../../core/palette.js';
import { clamp, lerp, noise3, smoothstep } from '../../core/random.js';
import { drift, loaf } from './bank/heap.js';

const { PI, cos, max, min, sin } = Math;
const HALF = 0.25, //  of its length
  SEAT = 0.118, //     the top of the slats
  LEAN = 0.24; //      of the back
const IRON = { kind: 'metal', color: mixColor('iron', 'pine', 0.4), rough: 0.55, metal: 0.25, snow: 0.35 },
  SLAT = { kind: 'wood', grain: 'x', snow: 0.3 },
  WOOL = { kind: 'cloth', snow: 0.12 };
const wood = (i) => mixColor(mixColor('cedarwood', 'weathered', 0.45), 'walnut', 0.12 + 0.16 * ((i * 0.618) % 1));
const lying = (yaw, pitch, roll = 0) => new Quaternion().setFromEuler(new Euler(pitch, yaw, roll, 'YXZ'));
/** Where the mitts are: the one on the post, waving, the other where it was left. */
const REST = [
  { p: [0.213, 0.2305, -0.0985], q: lying(PI + 0.5, 0.16, -0.05) },
  { p: [0.128, SEAT + 0.0135, -0.03], q: lying(-0.5, PI / 2 - 0.03, 0.06) },
];

/** One mitt, its cuff at the origin, the fingers up, the palm toward +z. s: 1 the left one, -1 the right one */
function mitt(k, s) {
  const blue = mixColor('turquoise', 'denim', 0.12),
    cream = 'canvas',
    c = new Clay({ blend: 0.01, color: blue });
  c.ball([0, 0.012, 0], 0.0172, { scale: [1, 1.1, 0.74] }); // the wrist, inside the cuff
  c.ball([0, 0.036, 0], 0.026, { scale: [0.86, 1.06, 0.54] });
  c.ball([-0.0008 * s, 0.057, 0.0012], 0.0225, { scale: [0.88, 1.04, 0.5] });
  c.limb(
    [
      [0.01 * s, 0.022, 0.001, 0.0098],
      [0.0265 * s, 0.0365, 0.0028, 0.0088],
      [0.0312 * s, 0.0495, 0.0032, 0.0076],
    ],
    { blend: 0.006 },
  );
  k.clay(c, { ...WOOL, cells: [0.016, 0.0074, 0.0037] });
  // the cuff, as wide as the hand, and a band of the same wool round it
  k.lathe(
    [
      [0.0145, -0.0085],
      [0.0178, -0.0078],
      [0.0186, 0.001],
      [0.0184, 0.0125],
      [0.0166, 0.0142],
    ],
    { ...WOOL, color: cream, seg: 22, scale: [1, 1, 0.74], crease: 1.2 },
  );
  if (!k.d) return;
  k.lathe(
    [
      [0.0216, 0.041],
      [0.0231, 0.0425],
      [0.0232, 0.0475],
      [0.0218, 0.049],
    ],
    { ...WOOL, color: cream, seg: 24, scale: [1.02, 1, 0.66], crease: 1.2 },
  );
  if (k.d === 2)
    for (let i = 0; i < 20; i++) {
      // what is knitted has ribs
      const a = ((i + 0.5) / 20) * PI * 2;
      k.tube(
        [
          [sin(a) * 0.0176, -0.0074, cos(a) * 0.0176 * 0.74],
          [sin(a) * 0.0185, 0.002, cos(a) * 0.0185 * 0.74],
          [sin(a) * 0.0178, 0.0128, cos(a) * 0.0178 * 0.74],
        ],
        0.0016,
        { ...WOOL, color: cream, seg: 5, steps: 3 },
      );
    }
}

/** One end of it: cast iron, with a horseshoe under the arm for luck. back, front: how much deeper the bank lies under these feet than in the middle */
function end(k, x, back, front) {
  const fine = k.d === 2,
    t = (pts, r = 0.0078, o = {}) =>
      k.tube(
        pts.map(([z, y]) => [x, y, z]),
        r,
        { ...IRON, seg: 8, steps: [3, 6, 14][k.d], ...o },
      );
  t([
    [-0.1 - back * 0.4, -back],
    [-0.074, 0.05],
    [-0.056, SEAT - 0.012],
    [-0.078, 0.172],
    [-0.1, 0.236],
  ]);
  t([
    [0.078 + front * 0.3, -front],
    [0.058, 0.045],
    [0.054, 0.08],
    [0.064, SEAT - 0.012],
  ]);
  t([
    [-0.058, SEAT - 0.014],
    [0, SEAT - 0.02],
    [0.066, SEAT - 0.012],
  ]);
  // the arm, rolled up at its end
  t(
    [
      [-0.082, 0.178],
      [-0.03, 0.192],
      [0.035, 0.188],
      [0.07, 0.17],
      [0.072, 0.15],
      [0.056, 0.147],
      [0.052, 0.158],
    ],
    0.0085,
    { steps: [4, 9, 22][k.d] },
  );
  if (!k.d) return;
  t(
    [
      [0.052, 0.182],
      [0.05, 0.15],
      [0.06, SEAT - 0.01],
    ],
    0.0062,
  );
  t(
    Array.from({ length: 11 }, (_, i) => {
      const a = lerp(-2.45, 2.45, i / 10);
      return [-0.012 + sin(a) * 0.021, 0.153 - cos(a) * 0.0235];
    }),
    0.0052,
    { steps: [0, 10, 22][k.d] },
  );
  t(
    [
      [-0.078, 0.046],
      [-0.008, 0.066],
      [0.06, 0.042],
    ],
    0.005,
  );
  for (const [z, y] of [
    [-0.102 - back * 0.4, -back],
    [0.08 + front * 0.3, -front],
  ])
    k.cyl(0.0135, 0.0115, 0.008, { ...IRON, seg: 12, at: [x, y + 0.002, z], bevel: fine ? 0.0015 : 0 });
}

export default {
  id: 'bench',
  anchor: { ...ANCHORS.bench, h: 3.4 }, // it looks straight at the Dome
  lod: [2.2, 10],
  static(k, ctx, h) {
    const d = k.d,
      fine = d === 2,
      deep = (x, z) => {
        const q = h.world([x, 0, z]);
        return clamp(h.at.y - ctx.terrain.heightAt(q.x, q.z) + 0.008, -0.02, 0.09);
      };
    for (const x of [-0.212, 0.212]) end(k, x, deep(x, -0.1), deep(x, 0.08));
    // the seat, and the back, whose top board carries the plate
    [-0.044, -0.017, 0.01, 0.037, 0.063].forEach((z, i) => {
      if (!d && i % 2) return;
      k.box(HALF * 2 - 0.012 * (i % 2), 0.0095, d ? 0.0225 : 0.045, {
        ...SLAT,
        color: wood(i),
        at: [0, SEAT - 0.0048 - (i === 4 ? 0.002 : 0), z],
        rot: [i === 4 ? 0.16 : 0, 0, 0],
        bevel: fine ? 0.0022 : 0,
        wob: 0.0008,
      });
    });
    k.at([0, SEAT + 0.012, -0.062], [-LEAN, 0, 0], () => {
      [0.018, 0.054, 0.098].forEach((y, i) =>
        k.box(HALF * 2 - 0.01 * (i % 2), i === 2 ? 0.046 : 0.026, 0.0095, {
          ...SLAT,
          color: wood(i + 5),
          at: [0, y, 0.0135],
          bevel: fine ? 0.0024 : 0,
          wob: 0.0008,
        }),
      );
      if (fine)
        for (const x of [-0.212, 0.212])
          for (const y of [0.018, 0.054, 0.098])
            k.ball(0.0042, { ...IRON, sub: 2, scale: [1, 1, 0.5], at: [x, y, 0.0185], color: 'steel' });
      const plate =
        d > 0 &&
        ctx.ink.region('bench', 640, 96, (c, { w, h }) => {
          c.fillStyle = css('ink');
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.font = `700 ${h * 0.6}px ${READ}`;
          c.fillText('Best seat outside the house', w / 2, h * 0.54, w * 0.93);
        });
      // on the back of the top board: whoever comes along the bank reads it with the Dome behind it
      k.box(0.208, 0.0315, 0.003, {
        kind: 'metal',
        color: 'brass',
        rough: 0.38,
        metal: 0.75,
        snow: 0,
        at: [0, 0.098, 0.0075],
        rot: [0, PI, 0],
        bevel: fine ? 0.0008 : 0,
        ...(plate ? { ink: plate, engrave: true } : {}),
      });
      if (fine)
        for (const x of [-0.099, 0.099])
          k.ball(0.0021, { kind: 'metal', color: 'brass', sub: 1, at: [x, 0.098, 0.0056], scale: [1, 1, 0.5] });
    });
    // snow: on the half of the seat that nobody has brushed, along the back but not where somebody leaned, and round the feet
    const line = (x0, x1, y, z, w, h, seed) =>
      loaf(
        k,
        (t) => {
          const x = lerp(x0, x1, t),
            e = max(0, 1 - (2 * t - 1) ** 6) ** 0.5;
          return {
            p: [x, y, z],
            side: [0, 0, -1],
            w: w * (0.82 + 0.3 * noise3(x * 21, seed, 1)) * (0.6 + 0.4 * e),
            h: h * (0.72 + 0.6 * noise3(x * 17, seed, 4)) * e + 0.001,
          };
        },
        [3, 8, 22][d],
        [2, 4, 8][d],
      );
    line(-0.246, -0.012, SEAT - 0.002, 0.008, 0.125, 0.036, 1);
    const top = SEAT + 0.012 + cos(LEAN) * 0.122,
      back = -0.062 - sin(LEAN) * 0.122 + 0.013;
    line(-0.247, -0.02, top, back, 0.017, 0.022, 2);
    line(0.15, 0.247, top, back, 0.017, 0.018, 3);
    const heap = (x0, z0, x1, z1, w, y) => drift(k, [x0, -deep(x0, z0), z0], [x1, -deep(x1, z1), z1], w, y);
    heap(-0.29, -0.108, -0.09, -0.098, 0.12, 0.036);
    heap(0.12, -0.108, 0.29, -0.1, 0.1, 0.028);
    if (d) heap(-0.27, 0.08, -0.15, 0.092, 0.075, 0.022);
    // from near by they are meshes of their own
    if (d < 2) REST.forEach(({ p, q }, i) => k.at(p, q, () => mitt(k, i ? -1 : 1)));
  },
  setup(ctx, h) {
    const mitts = REST.map(({ p, q }, i) => {
      const m = h.mesh(i ? 'right mitt' : 'left mitt', (k) => mitt(k, i ? -1 : 1), { at: p });
      m.quaternion.copy(q);
      m.visible = false;
      return m;
    });
    h.solid({ type: 'box', at: [0, SEAT / 2, 0], size: [HALF * 2, SEAT, 0.17] });
    h.solid({ type: 'box', at: [0, 0.18, -0.085], size: [HALF * 2, 0.13, 0.05] });
    h.api.perch = h.world([0.04, SEAT + 0.012 + cos(LEAN) * 0.122, -0.062 - sin(LEAN) * 0.122 + 0.013]).toArray(); // the bare part of the back, for a bird
    const up = [-1, 1].map((s) => ({ p: new Vector3(), q: new Quaternion(), palm: lying((s * PI) / 2 - 0.12 * s, -0.1) })),
      turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.6), // a little toward whoever stands behind the bench: palms seen from the edge are only two lines
      ahead = new Vector3(0, 0, 1),
      rest = REST.map(({ p, q }) => ({ p: new Vector3(...p), q })),
      at = h.world([0.1, SEAT + 0.15, 0.02]).toArray();
    let t = -1,
      done = 0;
    // they rise, clap three times, and lie down again as if nothing had happened
    const RISE = 0.6,
      BEAT = 0.42;
    const pose = (claps) => {
      const end = RISE + claps * BEAT,
        a = smoothstep(0, RISE, t) * (1 - smoothstep(end + 0.1, end + 0.85, t)),
        b = clamp((t - RISE) / BEAT, 0, claps),
        open = Math.abs(cos(b * PI)) * a, // they meet in the middle of every beat, and open like a book in between
        gap = 0.0145 + 0.026 * open;
      mitts.forEach((m, i) => {
        const s = i ? -1 : 1;
        up[i].p.set(s * gap, 0, 0).applyQuaternion(turn);
        up[i].p.x += 0.12;
        up[i].p.y += SEAT + 0.14 + 0.012 * sin(b * PI * 2) + 0.03 * sin(a * PI);
        up[i].p.z += 0.012;
        up[i].q
          .setFromAxisAngle(ahead, -0.5 * s * open)
          .multiply(up[i].palm)
          .premultiply(turn);
        m.position.lerpVectors(rest[i].p, up[i].p, a);
        m.quaternion.slerpQuaternions(rest[i].q, up[i].q, min(1, a * 1.15));
      });
      if (claps > done && b > done + 0.5) {
        done++;
        ctx.audio.play('clap', { at, gain: 0.32, rate: 0.62, caption: done === 1 ? 'two mitts clap' : '' });
        ctx.snow.burst({ at, power: 0.1, radius: 0.07 });
      }
      if (t > end + 0.9) {
        t = -1;
        ctx.dome.crowd.cheer(0.35); // over the water they have heard it
      }
    };
    h.touch({
      id: 'bench',
      name: 'The bench',
      meaning: 'It looks over the water to the Dome. Somebody left a pair of mitts, and somebody else put one on the post.',
      at: [0, 0.15, -0.01],
      r: 0.24,
      order: 44,
      // the seat, the water and the Dome in one picture; there is little room behind the bench, so on a narrow screen the camera has to be near and a little higher
      focus: () =>
        ctx.camera.aspect < 0.85
          ? { aim: [h.at.x - 0.05, h.at.y + 0.26, h.at.z], dist: 0.8, az: -0.12, el: 0.42 }
          : { dist: 1.6, az: h.at.h - PI + 0.05, el: 0.2 },
      act() {
        if (t < 0) {
          t = 0;
          done = 0;
        }
      },
    });
    return {
      update(dt) {
        const near = h.shown === 2;
        for (const m of mitts) m.visible = near;
        if (t < 0) return;
        if (!near && t === 0 && ctx.rig.busy) return; // somebody is on the way: they wait
        t += dt * (ctx.calm ? 0.6 : 1);
        pose(ctx.calm ? 1 : 3);
      },
    };
  },
};
