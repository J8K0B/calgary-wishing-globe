// The line of the CTrain: a bed with sleepers and two rails, the wire over it, a crossing on the way to City Hall, and the two tunnels it comes from and goes to.
import { mixColor } from '../../core/kit.js';
import { GROUND } from '../../core/layout.js';
import { TAU, rng } from '../../core/random.js';
import { CROSSING, MOUTH, RAIL, at, beside, sweep } from './train/line.js';
import { bar } from './lib/bar.js';
import { makeCrossing, posts } from './train/crossing.js';

const { sin, cos, PI, atan2, abs, max, min } = Math,
  POLES = 1.16, // from one pole to the next
  OUT = -0.235; // they stand on the side of the mountains
const p = {},
  q = {};
/** The poles: how far along the way. None where people cross, none in the station's light. */
const poles = Array.from({ length: 11 }, (_, i) => MOUTH[0] + 0.24 + i * POLES).map((s) => (abs(s - CROSSING) < 0.3 ? s + 0.34 : s));

/** One of the two mouths: a wall of concrete with a dark arch in it, and the snow that lies over the gallery behind. dir: which way is out of the hill. */
function portal(k, s0, dir) {
  const { d } = k,
    concrete = { kind: 'concrete', color: 'concrete', grain: 'z', gs: 1.6, aux: 0.5 };
  at(s0, p);
  k.at([p.x, GROUND, p.z], [0, atan2(p.tx * dir, p.tz * dir), 0], () => {
    // the wall, with sloping shoulders
    const W = 0.21,
      H = 0.42, // where the arch begins
      n = d === 2 ? 14 : d ? 8 : 5,
      hole = [[W, -0.06], ...Array.from({ length: n + 1 }, (_, i) => [cos((i / n) * PI) * W, H + sin((i / n) * PI) * W]), [-W, -0.06]],
      wall = [[-0.8, -0.06], [0.8, -0.06], [0.8, 0.1], [0.4, 0.74], [0.3, 0.8], [-0.3, 0.8], [-0.4, 0.74], [-0.8, 0.1]]; // prettier-ignore
    // an outline with the arch cut out of its foot
    const cut = [[-0.8, -0.06], ...[...hole].reverse(), [0.8, -0.06], ...wall.slice(2)];
    k.extrude(cut, 0.11, { at: [0, 0, 0], bevel: d === 2 ? 0.006 : 0, ...concrete });
    // a rim round the arch, and what drips from it
    if (d) {
      const ring = (r, z) => Array.from({ length: n + 1 }, (_, i) => [cos((i / n) * PI) * r, H + sin((i / n) * PI) * r, z]);
      k.tube([[W + 0.024, 0, 0.062], ...ring(W + 0.024, 0.062), [-W - 0.024, 0, 0.062]], 0.022, { straight: true, seg: d === 2 ? 8 : 5, caps: false, kind: 'concrete', color: 'concreteDark', aux: 1 }); // prettier-ignore
      const r = rng(`portal:${s0.toFixed(1)}`);
      for (let i = 0; i < (d === 2 ? 11 : 5); i++) {
        const a = PI * (0.16 + 0.68 * r()),
          l = 0.03 + 0.05 * r();
        k.cyl(0.0005, 0.0065, l, {
          at: [cos(a) * (W + 0.012), H + sin(a) * (W + 0.012) - l / 2 + 0.004, 0.075],
          seg: 6,
          kind: 'ice',
          color: 'ice',
          snow: 0,
        });
      }
    }
    // a coping along the top, and the snow on it
    const edge = [[-0.815, 0.09], [-0.41, 0.745], [-0.305, 0.808], [0.305, 0.808], [0.41, 0.745], [0.815, 0.09]]; // prettier-ignore
    bar(k, edge.map((e, i) => { const a = edge[max(0, i - 1)], b = edge[min(5, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { p: [e[0], e[1] - 0.012, 0], n: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0] }; }), { w: 0.17, t: 0.028, bevel: d === 2 ? 0.005 : 0 }, { kind: 'concrete', color: 'concrete', aux: 1, snow: 0.9 }); // prettier-ignore
    const cap = [[-0.82, 0.1], [-0.42, 0.76], [-0.31, 0.824], [0.31, 0.824], [0.42, 0.76], [0.82, 0.1]]; // prettier-ignore
    k.sheet(
      (u, v) => {
        const f = u * (cap.length - 1),
          i = min(cap.length - 2, Math.floor(f)),
          t = f - i,
          x = cap[i][0] + (cap[i + 1][0] - cap[i][0]) * t,
          y = cap[i][1] + (cap[i + 1][1] - cap[i][1]) * t,
          z = 0.075 - 0.2 * v,
          h = 0.045 * sin(PI * min(1, max(0, v))) ** 0.6 * (0.7 + 0.3 * sin(x * 9 + 1));
        return [x, y + h - 0.004, z];
      },
      d === 2 ? 40 : d ? 20 : 10,
      d === 2 ? 6 : d ? 3 : 2,
      { kind: 'snow', color: 'snow', snow: 0, two: false },
    );
    // inside: walls for a little way, then the dark
    const depth = 0.3,
      m = d ? 10 : 6,
      raw = { p: [], n: [], g: [], i: [] };
    const arc = [[W, -0.02], ...Array.from({ length: m + 1 }, (_, i) => [cos((i / m) * PI) * W, H + sin((i / m) * PI) * W]), [-W, -0.02]];
    arc.forEach(([x, y], i) => {
      const a = i === 0 ? 0 : i === arc.length - 1 ? PI : ((i - 1) / m) * PI;
      for (const z of [0.04, -depth]) {
        raw.p.push(x, y, z);
        raw.n.push(-cos(a), -sin(a), 0);
        raw.g.push(z, i * 0.06);
      }
      if (i) {
        const b = i * 2;
        raw.i.push(b - 2, b - 1, b, b, b - 1, b + 1);
      }
    });
    k.emit(raw, { kind: 'concrete', color: mixColor('concreteDark', 'black', 0.45), aux: 0.6, snow: 0 });
    k.quad(0.43, 0.68, { at: [0, 0.3, -depth], kind: 'paint', color: 'black', rough: 1, snow: 0 });
    if (d) k.ball(0.011, { at: [-0.3, 0.6, 0.066], sub: 2, kind: 'neon', color: 'amber', aux: 0.4 });
  });
  // the mound over the gallery, back to where the hill is higher than it
  const LEN = 2.1,
    r = rng(`mound:${s0.toFixed(1)}`),
    a = r() * TAU;
  k.sheet(
    (u, v) => {
      const back = v * LEN + 0.03,
        w = (0.5 - u) * 2.5 * dir,
        x = abs(w),
        y = 0.77 * Math.exp(-((x / 0.56) ** 3.2)) * (1 + 0.03 * sin(back * 5 + a) + 0.02 * sin(w * 7 + back * 3)) - 0.05 + 0.05 * v;
      beside(s0 - dir * back, w, q);
      return [q.x, GROUND + y, q.z];
    },
    d === 2 ? 44 : d ? 24 : 10,
    d === 2 ? 22 : d ? 10 : 4,
    { kind: 'snow', color: 'snow', snow: 0 },
  );
}

function build(k) {
  const { d } = k,
    a = MOUTH[0] - 0.38,
    b = MOUTH[1] + 0.38,
    n = d === 2 ? 180 : d ? 90 : 36,
    { bed, top, gauge } = RAIL;
  // the bed: gravel in the middle, snow down the sides
  sweep(k, [[-0.24, 0.015], [-0.165, bed - 0.012], [-0.14, bed]], a, b, n, { kind: 'snow', color: 'snow', snow: 0 }); // prettier-ignore
  sweep(k, [[0.14, bed], [0.165, bed - 0.012], [0.24, 0.015]], a, b, n, { kind: 'snow', color: 'snow', snow: 0 }); // prettier-ignore
  sweep(k, [[-0.14, bed], [0.14, bed]], a, b, n, { kind: 'stone', color: 'stoneDark', snow: 0.62, rough: 1 }); // prettier-ignore
  for (const s of [-1, 1]) {
    const w = s * gauge;
    if (!d) {
      sweep(k, [[w - 0.008, top - 0.012], [w + 0.008, top - 0.012]], a, b, n, { kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
      continue;
    }
    sweep(k, [[w - 0.0055, bed], [w - 0.0055, top]], a, b, n, { kind: 'metal', color: mixColor('rust', 'iron', 0.55), rough: 0.8, snow: 0.3 }); // prettier-ignore
    sweep(k, [[w + 0.0055, top], [w + 0.0055, bed]], a, b, n, { kind: 'metal', color: mixColor('rust', 'iron', 0.55), rough: 0.8, snow: 0.3 }); // prettier-ignore
    sweep(k, [[w - 0.0055, top], [w + 0.0055, top]], a, b, n, { kind: 'metal', color: 'silver', rough: 0.22, snow: 0 }); // prettier-ignore
  }
  if (d) {
    const r = rng('sleepers');
    for (let s = MOUTH[0] - 0.3; s < MOUTH[1] + 0.3; s += 0.088) {
      const o = (r() - 0.5) * 0.008,
        h = atan2(at(s + o, p).tx, p.tz) + (r() - 0.5) * 0.05,
        u = r();
      if (abs(s - CROSSING) < 0.2) continue;
      k.box(0.205 + 0.01 * u, 0.022, 0.036, { at: [p.x, GROUND + bed + 0.006, p.z], rot: [0, h, 0], bevel: d === 2 ? 0.004 : 0, kind: 'wood', color: 'weathered', snow: 0.55 + 0.4 * u, phase: u }); // prettier-ignore
    }
  }
  // poles and the wire
  const steel = { kind: 'metal', color: 'slate', snow: 0.5 },
    H = 0.72;
  for (const [i, s] of poles.entries()) {
    if (s > MOUTH[1] - 0.1) break;
    beside(s, OUT, p);
    const h = atan2(p.tx, p.tz);
    k.at([p.x, GROUND, p.z], [0, h, 0], () => {
      // local x is to the left of the way; the track lies toward -x
      if (!d) {
        k.box(0.016, H, 0.016, { at: [0, H / 2, 0], bevel: 0, ...steel });
        k.box(0.25, 0.012, 0.012, { at: [-0.125, H - 0.05, 0], bevel: 0, ...steel });
        return;
      }
      k.cyl(0.011, 0.0075, H, { base: true, seg: d === 2 ? 12 : 7, ...steel });
      k.cyl(0.02, 0.018, 0.05, { base: true, seg: d === 2 ? 14 : 8, kind: 'concrete', color: 'concreteDark', aux: 1 });
      k.tube([[0, H - 0.045, 0], [-0.25, H - 0.055, 0]], 0.0048, { straight: true, seg: d === 2 ? 8 : 5, ...steel }); // prettier-ignore
      k.tube([[0, H - 0.005, 0], [-0.14, H - 0.05, 0]], 0.003, { straight: true, seg: 5, ...steel }); // prettier-ignore
      k.tube([[-0.08, H - 0.052, 0], [-0.2, RAIL.wire + 0.012, 0], [-0.235 + (i % 2 ? 0.014 : -0.014), RAIL.wire + 0.003, 0]], 0.0028, { straight: true, seg: 5, ...steel }); // prettier-ignore
      if (d === 2) {
        for (const x of [-0.235, -0.02]) k.lathe([[0.004, -0.012], [0.009, -0.008], [0.005, -0.003], [0.009, 0.002], [0.004, 0.006]], { at: [x, H - 0.046, 0], seg: 10, kind: 'paint', color: 'oxblood', rough: 0.3, snow: 0 }); // prettier-ignore
        k.ball(0.0125, { at: [0, H + 0.002, 0], scale: [1, 0.7, 1], sub: 2, kind: 'snow', color: 'snow' });
      }
    });
  }
  if (d) {
    const wire = { kind: 'metal', color: 'iron', snow: 0 },
      s1 = MOUTH[1] - 0.02,
      points = (y, step, side) => {
        const out = [];
        for (let s = MOUTH[0] + 0.02; s <= s1 + 1e-6; s += step) {
          beside(min(s, s1), side(s), p);
          out.push([p.x, GROUND + y(s), p.z]);
        }
        return out;
      };
    // where one is between two poles, 0..1
    const between = (s) => {
      let i = 0;
      while (i < poles.length - 1 && poles[i + 1] <= s) i++;
      const lo = i || s >= poles[0] ? poles[i] : poles[0] - POLES,
        hi = i || s >= poles[0] ? (poles[i + 1] ?? lo + POLES) : poles[0];
      return min(1, max(0, (s - lo) / (hi - lo)));
    };
    const carry = (s) => H - 0.052 - 0.055 * 4 * between(s) * (1 - between(s));
    k.tube(points(() => RAIL.wire, 0.2, (s) => 0.014 * cos(((s - poles[0]) / POLES) * PI)), 0.0021, { seg: 4, steps: d === 2 ? 130 : 66, caps: false, ...wire }); // prettier-ignore
    k.tube(
      points(carry, 0.1, () => 0),
      0.0019,
      { seg: 4, straight: true, caps: false, ...wire },
    );
    if (d === 2)
      for (let s = MOUTH[0] + 0.12; s < s1; s += 0.19) {
        at(s, p);
        const y = carry(s);
        if (y - RAIL.wire > 0.02) k.tube([[p.x, GROUND + y, p.z], [p.x, GROUND + RAIL.wire, p.z]], 0.0011, { straight: true, seg: 4, caps: false, ...wire }); // prettier-ignore
      }
  }
  portal(k, MOUTH[0], 1);
  portal(k, MOUTH[1], -1);

  // the crossing: boards between the rails, and a ramp on both sides
  at(CROSSING, p);
  k.at([p.x, GROUND, p.z], [0, atan2(p.tx, p.tz), 0], () => {
    const wood = { kind: 'wood', color: 'walnut', snow: 0.35, bevel: d === 2 ? 0.003 : 0 };
    if (d) {
      const r = rng('crossing');
      for (const [w0, w1, m] of [
        [-0.05, 0.05, 3],
        [0.074, 0.15, 2],
        [-0.15, -0.074, 2],
      ])
        for (let i = 0; i < m; i++) {
          const w = (w1 - w0) / m;
          k.box(w - 0.003, 0.024, 0.37 + 0.012 * r(), { at: [w0 + w * (i + 0.5), top - 0.012, 0.004 * (r() - 0.5)], ...wood, phase: r() });
        }
    } else k.box(0.3, 0.02, 0.37, { at: [0, top - 0.012, 0], ...wood });
    for (const s of [-1, 1])
      k.sheet((u, v) => [s * (0.15 + 0.17 * u), (top - 0.002) * (1 - u) + 0.035 * u, (v - 0.5) * (0.37 + 0.1 * u) * s], d ? 6 : 1, d ? 3 : 1, { kind: 'earth', color: 'path', snow: 0.55 }); // prettier-ignore
    if (d) posts(k);
  });
}

export default {
  id: 'track',
  anchor: { x: 0, z: 0, h: 0, y: 0 },
  lod: [1.6, 7.5],
  static: build,
  setup(ctx, h) {
    // both walls of the tunnels are solid for the camera too: the static mesh sees to that. What moves here is the crossing.
    const crossing = makeCrossing(ctx);
    h.api.crossing = crossing;
    return crossing;
  },
};
